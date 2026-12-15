import json
from uuid import UUID, uuid4

from app.db import database
from app.main import app


async def test_proxy_docs_and_direct_docs(client):
    for prefix in ["/api", ""]:
        headers = {"X-Forwarded-Prefix": prefix}
        docs = await client.get("/docs", headers=headers)
        assert f"url: '{prefix}/openapi.json'" in docs.text
        schema = (await client.get("/openapi.json", headers=headers)).json()
        assert schema.get("servers", [{"url": ""}])[0]["url"] == prefix
        assert "/patients" in schema["paths"]


async def test_request_logs_use_templates_and_exclude_private_data(client, caplog):
    patient_id = uuid4()
    responses = [
        await client.get("/patients?search=SensitiveName"),
        await client.get(f"/patients/{patient_id}"),
        await client.post("/patients", json={"first_name": "SensitiveName"}),
        await client.get("/unknown/SensitiveName"),
    ]
    events = [json.loads(r.message) for r in caplog.records if r.name == "pmd.requests"]
    assert [e["route"] for e in events] == ["/patients", "/patients/{id}", "/patients", "unmatched"]
    assert [e["status"] for e in events] == [200, 404, 422, 404]
    assert len({e["request_id"] for e in events}) == 4
    for event, response in zip(events, responses, strict=True):
        assert UUID(event["request_id"]).version == 4
        assert event["request_id"] == response.headers["X-Request-ID"]
        assert event["duration_ms"] >= 0
        assert event["method"] == response.request.method
    assert "SensitiveName" not in json.dumps(events)
    assert str(patient_id) not in json.dumps(events)


async def test_unexpected_errors_are_sanitized(client, caplog):
    def fail():
        raise RuntimeError("Sensitive exception text")

    app.dependency_overrides[database] = fail
    response = await client.get("/patients")
    assert response.status_code == 500
    assert response.json() == {"detail": "Internal server error"}
    event = json.loads(next(r.message for r in caplog.records if r.name == "pmd.requests"))
    assert event["error_type"] == "RuntimeError"
    assert event["status"] == 500
    assert event["request_id"] == response.headers["X-Request-ID"]
    assert "Sensitive exception text" not in caplog.text
