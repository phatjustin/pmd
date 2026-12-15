from datetime import date
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, select

from app.db import Note, database
from app.main import app
from app.schemas import age_at
from app.seed import seed
from app.services import recorded

PROFILE = {
    "first_name": "Casey",
    "last_name": "Rivera",
    "date_of_birth": "1988-02-28",
    "blood_type": "B+",
    "conditions": ["Asthma"],
    "allergies": [],
}
ENTRY = {"timestamp": "2026-01-17T08:00:00-08:00", "content": "Follow-up requested."}


def test_age():
    assert age_at(date(2000, 2, 29), date(2025, 2, 28)) == 24
    assert age_at(date(2000, 2, 29), date(2025, 3, 1)) == 25


def test_unknown_allergies_are_distinct():
    assert recorded(None) == "not recorded"
    assert recorded([]) == "none reported"


async def test_endpoints_without_database():
    mock = AsyncMock()
    mock.get.return_value = None
    app.dependency_overrides[database] = lambda: mock
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            assert (await client.get("/health")).json() == {"status": "ok"}
            assert (await client.get(f"/patients/{uuid4()}")).status_code == 404
            assert (await client.post("/patients", json={})).status_code == 422
            mock.commit.assert_not_called()
    finally:
        app.dependency_overrides.clear()


@pytest.mark.parametrize(
    "bad",
    [
        {"first_name": "  "},
        {"date_of_birth": "3000-01-01"},
        {"last_visit": "1900-01-01"},
        {"status": "bad"},
        {"blood_type": "X"},
        {"phone": "123"},
        {"email": "a@"},
        {"id": 1},
    ],
)
async def test_validation(client, bad):
    assert (await client.post("/patients", json=PROFILE | bad)).status_code == 422


async def create(client, **data):
    response = await client.post("/patients", json=PROFILE | data)
    assert response.status_code == 201, response.text
    return "/patients/" + response.json()["id"]


async def test_profile(client):
    url = await create(client)
    assert (await client.get(url)).json()["first_name"] == "Casey"
    assert (await client.put(url, json=PROFILE | {"status": "pending"})).status_code == 200
    assert (await client.get(url)).json()["status"] == "pending"
    assert (await client.delete(url)).status_code == 204
    assert (await client.get(url)).status_code == 404


async def test_queries(client, db):
    await seed(db)
    await seed(db)
    pages = []
    for page in range(1, 4):
        result = (
            await client.get(f"/patients?page_size=50&page={page}&sort_by=age&sort_order=desc")
        ).json()
        assert result["total"] == 150 and result["total_pages"] == 3
        pages.extend(result["items"])
    assert len({p["id"] for p in pages}) == 150
    ages = [p["age"] for p in pages]
    assert ages == sorted(ages, reverse=True)
    result = await client.get("/patients", params={"search": "AVERY rive", "status": "active"})
    assert result.json()["total"] == 1
    assert (await client.get("/patients?search=%25")).json()["total"] == 0
    assert (await client.get("/patients?page_size=101")).status_code == 422
    assert (await client.get("/patients?sort_by=address")).status_code == 422
    overview = (await client.get("/dashboard?days=7")).json()
    assert len(overview["visits"]) == 7 and sum(overview["counts"].values()) == 150
    assert overview["notes"] == 300 and len(overview["recent"]) == 6


async def test_notes_and_summary(client, db):
    url = await create(client)
    other = await create(client, first_name="Sam")
    notes = url + "/notes"
    summary = url + "/summary"
    assert "No clinical notes" in (await client.get(summary)).json()["summary"]
    for bad in [{"content": " "}, {"timestamp": "2026-01-01T09:00:00"}]:
        assert (await client.post(notes, json=ENTRY | bad)).status_code == 422
    response = await client.post(notes, json=ENTRY)
    assert response.status_code == 201
    note_id = response.json()["id"]
    await client.post(notes, json={"timestamp": "2025-01-01T09:00:00Z", "content": "First visit"})
    listed = (await client.get(notes)).json()
    assert listed[0]["id"] == note_id and "16:00:00" in listed[0]["timestamp"]
    text = (await client.get(summary)).json()["summary"]
    assert text.index("First visit") < text.index("Follow-up")
    assert all(s in text for s in ["Casey Rivera", "B+", "Asthma", "none reported"])
    assert (await client.delete(f"{other}/notes/{note_id}")).status_code == 404
    assert (await client.delete(f"{notes}/{note_id}")).status_code == 204
    assert "Follow-up" not in (await client.get(summary)).json()["summary"]
    await client.delete(url)
    assert await db.scalar(select(func.count()).select_from(Note)) == 0


async def test_empty_dashboard(client):
    response = await client.get("/dashboard")
    assert response.status_code == 200
    assert response.json()["visits"] == [0] * 14
    assert response.json()["recent"] == []
    assert (await client.get("/dashboard?days=42")).status_code == 422


async def test_updates_do_not_mix_records(client):
    first = await create(client)
    second = await create(client, first_name="Ari")
    await client.post(first + "/notes", json=ENTRY)
    await client.put(first, json=PROFILE | {"allergies": ["Latex"], "first_name": "Quinn"})
    first_summary = (await client.get(first + "/summary")).json()["summary"]
    assert "Latex" in first_summary and "Quinn Rivera" in first_summary
    assert ENTRY["content"] in first_summary
    assert (await client.get(second + "/notes")).json() == []
    assert "Latex" not in (await client.get(second + "/summary")).json()["summary"]
