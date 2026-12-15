# Patient Management Dashboard

[![CI status on main](https://github.com/phatjustin/pmd/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/phatjustin/pmd/actions/workflows/ci.yml)

PMD stands for **Patient Management Dashboard**. It gives staff at a medical practice one place to search patient records, update profiles and add clinical notes. The dashboard shows recent visits and patient counts by status. Before a visit, staff can review a patient’s conditions, allergies and past notes in a single summary.

On first startup, PMD loads demo data for 150 fictional patients, including 300 clinical notes.

## Run with Docker

Install Docker with Compose v2. Run this command from the repository root.

```sh
docker compose up --build
```

Open [the dashboard](http://localhost:3000), [API documentation](http://localhost:3000/api/docs) or [the health check](http://localhost:3000/api/health). The API waits for PostgreSQL, applies Alembic migrations and seeds the database once. A named volume keeps your changes between restarts.

Try searching for `Avery Rivera` under **Patients**. Open the record, add a clinical note and check **Summary**. Delete the note and check the summary again.

### Shortcuts

Run these commands from the repository root. Use a second terminal while `make up` is running.

| Command | Action |
| --- | --- |
| `make up` | Build and start all three services. |
| `make down` | Stop and remove the containers, keeping the database volume. |
| `make test` | Run pytest inside the running backend container using an isolated in-memory database. |
| `make lint` | Run Ruff inside the running backend and ESLint locally. Run `npm ci` in `frontend/` first. |

Docker uses the defaults in [docker-compose.yml](docker-compose.yml). For overrides, copy `.env.example` to `.env` in the root. If another PostgreSQL instance uses port 5432, set `DB_PORT=5433`. If port 8000 is busy, set `API_PORT=8001`. The dashboard links to the API through `/api` on the web port, so changing the published API port requires no frontend changes.

## Local development

Use this setup for hot reload and editor support. Stop the full Compose stack first with `docker compose down`. The steps below assume the default ports and credentials.

### Python environment and versioning

Install [uv](https://docs.astral.sh/uv/getting-started/installation/) once. On macOS, use `brew install uv`. Open a new terminal or deactivate any other project environment. Start in the repository root.

```sh
docker compose up -d --wait db
cd backend
uv python install
uv sync --locked
cat .python-version
uv run python --version
uv run python -c "import sys; print(sys.executable)"
```

The pin in `backend/.python-version` selects Python 3.13, allowing patch releases. The interpreter path should end in `backend/.venv/bin/python`. Select it in your editor. The virtual environment belongs to this project. Git tracks the version pin, `pyproject.toml` and `uv.lock`.

Use `uv run` directly or run `source .venv/bin/activate` from `backend/` and `deactivate` when switching projects. Run `uv sync --locked` after pulling dependency changes. To change the Python version intentionally, run `uv python pin` with the new version number and update the Docker image and supported version range together.

### Start the API

Run these commands from `backend/`.

```sh
uv run alembic upgrade head
uv run python -m app.seed
uv run uvicorn app.main:app --reload --no-access-log
```

Set `DATABASE_URL` in the shell when using a different PostgreSQL instance. The default is `postgresql+asyncpg://pmd:pmd@localhost:5432/pmd`.

### Start the web app

Use Node.js 24 and npm. In a second terminal, start in the repository root.

```sh
cd frontend
npm ci
npm run dev
```

Open [Vite on port 5173](http://localhost:5173). Both Vite and Nginx forward `/api/` requests to FastAPI, so a page such as `/patients` can coexist with the API route of the same name.

## Tests and code quality

### Continuous integration

The [GitHub Actions workflow](.github/workflows/ci.yml) runs three jobs on pull requests and pushes to `main`.

- **Backend** checks linting and formatting with Ruff, applies and checks Alembic migrations on PostgreSQL 17, then runs pytest with coverage.
- **Frontend** runs ESLint, Prettier and TypeScript checks, then builds the production app with Vite.
- **Browser** builds and starts the full stack with Docker Compose, then runs Playwright tests in desktop and mobile Chromium.

All three jobs [passed on `c78e3b5`](https://github.com/phatjustin/pmd/actions/runs/49482369531). The local SQLite run passed all 19 backend tests with 98% statement coverage.

### Backend

For a quick check with SQLite in memory, run these commands from `backend/`.

```sh
uv sync --locked
uv run ruff check .
uv run ruff format --check .
uv run pytest --cov=app --cov-report=term-missing --cov-report=xml
```

### PostgreSQL and Docker

To run the suite on PostgreSQL 17 with Python 3.13, start in the repository root. These commands use the default database credentials and work with custom host ports. Skip the `createdb` line if this volume already has a `pmd_test` database.

```sh
docker compose config --quiet
docker compose up --build --wait --wait-timeout 150
docker compose exec -T db createdb -U pmd pmd_test
docker compose exec -T backend sh -ec '
  export DATABASE_URL=postgresql+asyncpg://pmd:pmd@db:5432/pmd_test
  export TEST_DATABASE_URL="$DATABASE_URL"
  uv run alembic upgrade head
  uv run alembic check
  uv run pytest --cov=app --cov-report=term-missing --cov-report=xml
'
```

Tests require a dedicated PostgreSQL database ending in `_test` and roll back each test's changes. Leave the services running for the browser tests.

### Frontend and browser tests

Run these commands from `frontend/` using Node.js 24. Only the last command needs the running application.

```sh
npm ci
npm run lint
npm run format:check
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright targets `http://127.0.0.1:3000` by default. Set `BASE_URL` to test the Vite server or another local port. To apply formatting, run `npm run format` in `frontend/` or `uv run ruff format .` in `backend/`.

## Architecture

```mermaid
flowchart TD
    UI["React and TypeScript"] -->|"/api"| Proxy["Nginx or Vite"]
    Proxy --> API["FastAPI and Pydantic"]
    API --> Services["Patient queries and summaries"]
    Services --> ORM["SQLAlchemy"]
    API -->|Writes| ORM
    ORM --> DB[("PostgreSQL")]
    Alembic["Alembic"] -->|Migrations| DB
```

## Stack and design

| Area | Implementation |
| --- | --- |
| Interface | React, TypeScript and Vite. TanStack Router handles URLs. React lazy loading keeps the form code out of the initial bundle. CSS switches from a table to compact rows on small screens. Floating UI positions chart tooltips. |
| Server state | TanStack Query caches results by search, status, sort and page. Axios cancels obsolete requests. Search waits 300 ms after typing stops. |
| Forms | The create and edit screens share a native form with Zod validation. FastAPI validates every request with Pydantic. |
| Database | SQLAlchemy and asyncpg handle PostgreSQL access. Sorting and pagination run in SQL. A patient ID breaks ties between matching sort values. |
| Summaries | A local template combines profile data with notes in chronological order. Adding or deleting a note invalidates that patient's cached summary. No external API key is required. |

The dashboard groups patients by their most recent visit. A patient contributes at most once to the chart. A separate encounters table would be needed to count every appointment.

The URL keeps the search term, status, sort order, page and page size when you return to the list. Use fictional data because search terms can appear in browser history. Each condition and allergy has its own entry, so commas stay inside the original text. Blank means unknown. **None reported** records an explicit empty list.

A note draft stays in memory while you switch tabs on a patient record. PMD asks before discarding unsaved text when leaving the record. Only submitted notes appear in the summary.

## Request logs

Run `docker compose logs -f backend` and match the response header `X-Request-ID` to `request_id`. Each JSON event records the HTTP method, route template, status and duration in milliseconds. Unexpected errors include the exception type. The request logger excludes request bodies, query strings, patient IDs and exception messages.

See the [API guide](docs/API.md) for endpoints, example requests and error handling.

## Stretch goals

1. **API tests.** Pytest and HTTPX cover validation, CRUD, query parameters, note ownership, summary updates and repeatable seeding.
2. **End-to-end tests.** Playwright exercises the main patient workflow, validation and network failures in desktop and mobile Chromium.
3. **[Continuous integration](#continuous-integration).** The workflow saves backend coverage reports and collects screenshots and traces when browser tests fail. Deployment is outside the scope of this project.

## Future improvements

- Integrate OpenID Connect for staff sign-in and multifactor authentication. Check practice membership and role permissions for every record.
- Audit patient record access and edits separately from request logs. Add metrics and distributed tracing for slow requests.
- Use record versions to detect conflicting edits before a save overwrites another staff member’s changes.
- Move long-running exports to a background queue when practices need them.
