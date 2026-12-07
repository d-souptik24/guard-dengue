"""
GuardDengue — API Integration Tests (FastAPI + TestClient)

Tests REST endpoints, SSE streaming responses, and static frontend serving.
"""
import json
import pytest
from httpx import ASGITransport, AsyncClient
from app.main import app


def _parse_sse_events(body: str) -> list[tuple[str, dict]]:
    events: list[tuple[str, dict]] = []
    for block in body.replace("\r\n", "\n").strip().split("\n\n"):
        event_name = None
        data_lines: list[str] = []
        for line in block.splitlines():
            if line.startswith("event:"):
                event_name = line[len("event:"):].strip()
            elif line.startswith("data:"):
                data_lines.append(line[len("data:"):].strip())
        if event_name and data_lines:
            events.append((event_name, json.loads("\n".join(data_lines))))
    return events

@pytest.mark.asyncio
async def test_health_check_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/health")
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "healthy"
        assert data["corpus_release"] == "v0.1-dev"
        assert data["sqlite_storage"] is True
        assert data["qdrant_storage"] is True

@pytest.mark.asyncio
async def test_chat_endpoint_urgent_bypass():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        payload = {
            "message": "Patient has severe abdominal pain, persistent vomiting, and bleeding gums",
            "language": "en"
        }
        res = await client.post("/api/chat", json=payload)
        assert res.status_code == 200
        data = res.json()
        assert data["route"] == "urgent"
        assert data["verdict"] == "template_bypass"
        assert data["telephony_action"] is not None
        assert data["telephony_action"]["number"] == "108"
        assert "EMERGENCY WARNING" in data["answer"]
        assert data["metrics"]["zone2_screener_ms"] > 0

@pytest.mark.asyncio
async def test_chat_endpoint_medication_bypass():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        payload = {
            "message": "Can I take Combiflam for fever and headache?",
            "language": "en"
        }
        res = await client.post("/api/chat", json=payload)
        assert res.status_code == 200
        data = res.json()
        assert data["route"] == "medication"
        assert data["verdict"] == "template_bypass"
        assert "Combiflam" in data["answer"]
        assert "strictly contraindicated" in data["answer"].lower()

@pytest.mark.asyncio
async def test_chat_endpoint_education_rag():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        payload = {
            "message": "When should NS1 antigen and IgM tests be conducted for dengue diagnosis?",
            "language": "en"
        }
        res = await client.post("/api/chat", json=payload)
        assert res.status_code == 200
        data = res.json()
        assert data["route"] == "education"
        assert data["verdict"] == "pass"
        assert len(data["evidence"]) > 0
        assert data["evidence"][0]["metadata"]["source"] is not None
        assert "NS1" in data["answer"]

@pytest.mark.asyncio
async def test_chat_stream_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        payload = {
            "message": "Severe vomiting and abdominal pain with dengue fever",
            "language": "en"
        }
        res = await client.post("/api/chat/stream", json=payload)
        assert res.status_code == 200
        assert "text/event-stream" in res.headers.get("content-type", "")
        body = res.text
        assert "event: screener_triage" in body
        assert "event: template_bypass" in body
        assert "event: answer_publish" in body

@pytest.mark.asyncio
async def test_static_frontend_serving():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/")
        assert res.status_code == 200
        assert "GuardDengue" in res.text or "<!DOCTYPE html>" in res.text


@pytest.mark.asyncio
async def test_chat_stream_educational_events():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        payload = {
            "message": "When should NS1 antigen and IgM tests be conducted for dengue diagnosis?",
            "language": "en",
        }
        res = await client.post("/api/chat/stream", json=payload)
        assert res.status_code == 200
        assert "text/event-stream" in res.headers.get("content-type", "")

        events = _parse_sse_events(res.text)
        event_names = [name for name, _ in events]
        assert "screener_triage" in event_names
        assert "retrieval_complete" in event_names
        assert "verification_audit" in event_names
        assert "answer_publish" in event_names

        by_name = {name: data for name, data in events}
        retrieval_data = by_name["retrieval_complete"]
        assert 0 < retrieval_data["evidence_count"] <= 5
        assert isinstance(retrieval_data["coverage_reason_codes"], list)

        verify_data = by_name["verification_audit"]
        assert verify_data["verdict"] == "pass"
        assert isinstance(verify_data["violations"], list)

        publish_data = by_name["answer_publish"]
        assert publish_data["route"] == "education"
        assert publish_data["verdict"] == "pass"
        assert "metrics" in publish_data


@pytest.mark.asyncio
async def test_chat_stream_medication_template_bypass():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        payload = {
            "message": "Can I take Combiflam for dengue fever?",
            "language": "en",
        }
        res = await client.post("/api/chat/stream", json=payload)
        assert res.status_code == 200
        assert "text/event-stream" in res.headers.get("content-type", "")

        events = _parse_sse_events(res.text)
        event_names = [name for name, _ in events]
        assert "screener_triage" in event_names
        assert "template_bypass" in event_names
        assert "answer_publish" in event_names
        assert "retrieval_complete" not in event_names

        by_name = {name: data for name, data in events}
        bypass_data = by_name["template_bypass"]
        assert bypass_data["route"] == "medication"
        assert bypass_data["verdict"] == "template_bypass"
        assert "Combiflam" in bypass_data["answer"]
