.PHONY: up down test lint

up:
	docker compose up --build

down:
	docker compose down

test:
	docker compose exec -T backend uv run pytest

lint:
	docker compose exec -T backend uv run ruff check .
	npm --prefix frontend run lint
