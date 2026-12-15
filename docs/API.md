# PMD API

[Back to the README](../README.md)

The examples use fictional data and call FastAPI at `http://localhost:8000`. Open [Swagger UI](http://localhost:8000/docs) to try a request, or download the [OpenAPI schema](http://localhost:8000/openapi.json).

When using Docker, [Swagger UI through the dashboard](http://localhost:3000/api/docs) works even if the published API port changes. For the examples below, replace `8000` with your configured `API_PORT` if needed.

Each response includes an `X-Request-ID` header. Use this ID to look up a request in the backend logs. Unexpected errors return HTTP 500 with a generic message.

## Endpoints

Use the patient's UUID for `{id}` and the note's UUID for `{note_id}`. Requests and responses use JSON. A successful delete returns an empty body.

| Method | Path | Success | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | 200 | Return `{"status":"ok"}`. |
| GET | `/dashboard` | 200 | Read status counts, note count, six recent patients and daily counts by last visit. |
| GET | `/patients` | 200 | Search, filter, sort and page through patients. |
| GET | `/patients/{id}` | 200 | Read a patient's profile. |
| POST | `/patients` | 201 | Create a patient and return the saved profile. |
| PUT | `/patients/{id}` | 200 | Replace the editable profile fields. |
| DELETE | `/patients/{id}` | 204 | Delete a patient. |
| GET | `/patients/{id}/notes` | 200 | List notes, newest first. |
| POST | `/patients/{id}/notes` | 201 | Save a timestamped note. |
| DELETE | `/patients/{id}/notes/{note_id}` | 204 | Delete a note belonging to this patient. |
| GET | `/patients/{id}/summary` | 200 | Generate a summary from the profile and current notes. |

## Dashboard

`GET /dashboard?days=14` accepts `7`, `14` or `30` days. The default is 14. The first entry in `visits` corresponds to `start` and the last corresponds to today in UTC. A patient with no recorded visit is included in the status counts only.

## Search patients

The list endpoint accepts these query parameters. When two patients have the same sort value, the API uses the patient ID to keep their order consistent.

| Parameter | Default | Accepted values |
| --- | --- | --- |
| `search` | No search | A case-insensitive match on part of a first or last name |
| `status` | All statuses | `active`, `inactive`, `pending` |
| `sort_by` | `last_name` | `last_name`, `first_name`, `age`, `last_visit`, `status` |
| `sort_order` | `asc` | `asc`, `desc` |
| `page` | `1` | Integer from 1 to 1,000,000 |
| `page_size` | `20` | Integer from 1 to 100 |

```sh
curl 'http://localhost:8000/patients?search=rivera&status=active&sort_by=last_visit&sort_order=desc&page=1&page_size=20'
```

The response includes `items`, `total`, `page`, `page_size` and `total_pages`. The total counts all matching patients. An empty search result returns `200` with an empty `items` array.

## Create a patient and add a note

First name, last name and date of birth are required. Send dates as `YYYY-MM-DD`. The API calculates age from the date of birth. A last visit cannot precede birth. Neither date can be in the future.

`PUT` replaces the editable fields. Omitted optional values return to their defaults. Exclude the read-only `id` and `age` fields. Use `null` for unknown conditions or allergies and `[]` when none were reported. Deleting a patient deletes the associated notes.

```sh
curl -i http://localhost:8000/patients \
  -H 'Content-Type: application/json' \
  -d '{
    "first_name": "Alex",
    "last_name": "Rivera",
    "date_of_birth": "1986-05-14",
    "email": "alex.rivera@example.com",
    "phone": "213-555-0142",
    "address": "123 Example Street",
    "city": "Los Angeles",
    "state": "CA",
    "zip_code": "90012",
    "blood_type": "O+",
    "status": "active",
    "conditions": ["Asthma"],
    "allergies": ["Penicillin"],
    "last_visit": "2026-11-20"
  }'
```

Replace the example UUID below with the `id` from the create response. Include a time zone in each note timestamp. The API stores timestamps in UTC. Note content must contain 1 to 5,000 characters after trimming whitespace.

```sh
patient_id='e1063cb3-143f-4d0a-a44b-a201bf9d60b0'
curl -i "http://localhost:8000/patients/$patient_id/notes" \
  -H 'Content-Type: application/json' \
  -d '{
    "timestamp": "2026-11-20T16:30:00Z",
    "content": "Patient requested a copy of the visit summary."
  }'

curl "http://localhost:8000/patients/$patient_id/summary"
```

The summary includes the patient's name, age, blood type, conditions and allergies. It describes the recorded notes in chronological order. If the patient has no notes, the summary says so.

## Error handling

| Status | Example | Client action |
| --- | --- | --- |
| `404 Not Found` | The patient does not exist, or the note does not belong to the patient in the URL. | Refresh the patient list or the patient's notes. |
| `422 Unprocessable Entity` | A date of birth is in the future, a note is blank or the requested page size exceeds 100. | Use the field location and message in `detail` to show what needs to change. |
| `500 Internal Server Error` | The server could not complete the request. | Keep unsaved form values. Check whether a write succeeded before submitting it again. |
