"""API tests for /api/v1/assistant/* with an offline provider."""

import pytest
from fastapi.testclient import TestClient

from app import routers
from app.ai.resilience import reset_limits
from app.ai.service import AssistantService
from app.ai.providers.local import LocalProvider
from app.config import Settings
from app.main import app
from app.services import assistant_store
from app.services.assistant_sessions import clear_sessions
from app.services.guide_index import GuideIndex

client = TestClient(app)


def _doc(path, title, body="", headings=None, kind="product", description=""):
    return {
        "key": path.lstrip("/"),
        "path": path,
        "title": title,
        "description": description,
        "kind": kind,
        "headings": headings or [],
        "body": body,
        "bodySource": "html",
        "tokenCount": 0,
    }


def _index():
    return GuideIndex.from_docs(
        [
            _doc(
                "/products/hcm",
                "SAP SuccessFactors HCM",
                body="HR employees payroll talent recruitment",
                headings=[{"level": 1, "text": "Autonomous HCM", "anchor": "overview"}],
                description="Human capital management software for HR teams.",
            ),
            _doc(
                "/about",
                "About SAP",
                body="SAP is a software company",
                kind="company",
                description="Company information.",
            ),
            _doc(
                "/about/what-is-sap",
                "What is SAP?",
                body="SAP develops enterprise software for business.",
                kind="company",
                description="Definition and meaning of SAP.",
            ),
        ]
    )


@pytest.fixture
def assistant_client(monkeypatch):
    index = _index()
    settings = Settings(
        _env_file=None,
        environment="development",
        ai_provider="local",
        assistant_rate_limit_per_minute=100,
    )
    service = AssistantService(
        settings=settings,
        provider=LocalProvider(index=index),
        index=index,
    )
    monkeypatch.setattr(routers.assistant, "get_service", lambda: service)
    monkeypatch.setattr(assistant_store, "create_lead", lambda payload, user_id=None: ("lead-1", True))
    monkeypatch.setattr(assistant_store, "save_feedback", lambda payload: None)
    reset_limits()
    clear_sessions()
    return client


def test_status_reports_local_mode(assistant_client):
    response = assistant_client.get("/api/v1/assistant/status")
    assert response.status_code == 200
    body = response.json()
    assert body["enabled"] is True
    assert body["indexLoaded"] is True
    assert body["pageCount"] == 3
    assert body["mode"] == "local"
    assert body["configured"] is True
    assert "maxMessageChars" in body["limits"]


def test_chat_json_returns_answer_citations_and_actions(assistant_client):
    response = assistant_client.post(
        "/api/v1/assistant/chat",
        params={"stream": "false"},
        json={"message": "I need HR software", "page": {"path": "/products/hcm"}},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["answer"]
    assert body["conversationId"]
    assert body["provider"] == "local"
    assert any(item["path"] == "/products/hcm" for item in body["citations"])
    assert any(action["type"] == "suggest_pages" for action in body["actions"])


def test_chat_stream_emits_expected_events(assistant_client):
    with assistant_client.stream(
        "POST",
        "/api/v1/assistant/chat",
        json={"message": "Open HR software", "page": {"path": "/products/hcm"}},
    ) as response:
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/event-stream")
        body = "".join(response.iter_text())

    assert "event: meta" in body
    assert "event: token" in body
    assert "event: citation" in body
    assert "event: action" in body
    assert "event: done" in body
    assert '"mode": "local"' in body


def test_show_me_product_skips_refusal_and_navigates(assistant_client):
    response = assistant_client.post(
        "/api/v1/assistant/chat",
        params={"stream": "false"},
        json={"message": "Show me HR software", "page": {"path": "/"}},
    )
    assert response.status_code == 200
    body = response.json()
    assert "confident" not in body["answer"].lower()
    assert body["citations"][0]["path"] == "/products/hcm"
    assert any(
        action["type"] == "navigate" and action["path"] == "/products/hcm"
        for action in body["actions"]
    )


def test_chat_rejects_empty_message(assistant_client):
    response = assistant_client.post(
        "/api/v1/assistant/chat", params={"stream": "false"}, json={"message": "   "}
    )
    assert response.status_code == 422


def test_lead_requires_consent(assistant_client):
    response = assistant_client.post(
        "/api/v1/assistant/lead",
        json={"name": "A Person", "email": "a@example.com", "consent": False},
    )
    assert response.status_code == 422


def test_lead_with_consent_is_accepted(assistant_client):
    response = assistant_client.post(
        "/api/v1/assistant/lead",
        json={
            "name": "A Person",
            "email": "a@example.com",
            "company": "Example",
            "consent": True,
            "consentVersion": "2026-12",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is True
    assert body["id"] == "lead-1"
    assert body["persisted"] is True


def test_lead_reports_storage_failure_truthfully(assistant_client, monkeypatch):
    monkeypatch.setattr(
        assistant_store,
        "create_lead",
        lambda payload, user_id=None: ("lead-2", False),
    )
    response = assistant_client.post(
        "/api/v1/assistant/lead",
        json={"name": "A Person", "email": "a@example.com", "consent": True},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is False
    assert body["persisted"] is False
    assert "couldn't store" in body["message"]


def test_rate_limit_returns_429(monkeypatch):
    index = _index()
    settings = Settings(
        _env_file=None,
        environment="development",
        ai_provider="local",
        assistant_rate_limit_per_minute=1,
    )
    service = AssistantService(
        settings=settings, provider=LocalProvider(index=index), index=index
    )
    monkeypatch.setattr(routers.assistant, "get_service", lambda: service)
    reset_limits()

    payload = {"message": "HR", "page": {"path": "/products/hcm"}}
    first = client.post("/api/v1/assistant/chat", params={"stream": "false"}, json=payload)
    second = client.post("/api/v1/assistant/chat", params={"stream": "false"}, json=payload)
    assert first.status_code == 200
    assert second.status_code == 429
    assert second.headers.get("retry-after")


def test_feedback_is_accepted(assistant_client):
    response = assistant_client.post(
        "/api/v1/assistant/feedback", json={"rating": "up", "comment": "helpful"}
    )
    assert response.status_code == 202
    assert response.json()["ok"] is True


def _until(ws, kind: str) -> dict:
    for _ in range(30):
        event = ws.receive_json()
        if event.get("type") == kind:
            return event
    raise AssertionError(f"did not receive {kind}")


def test_websocket_keeps_chat_open_across_reconnect(assistant_client):
    with assistant_client.websocket_connect("/api/v1/assistant/ws") as first:
        first.send_json({"type": "hello", "sessionId": "refresh-session"})
        opened = first.receive_json()
        assert opened["type"] == "snapshot"
        assert opened["restored"] is False
        assert opened["open"] is False

        first.send_json({"type": "state", "open": True})
        first.send_json({"type": "chat", "message": "What is SAP?", "page": {"path": "/"}})
        done = _until(first, "done")
        assert done["message"]["content"]
        assert done["message"]["streaming"] is False

    with assistant_client.websocket_connect("/api/v1/assistant/ws") as second:
        second.send_json({"type": "hello", "sessionId": "refresh-session"})
        restored = second.receive_json()
        assert restored["restored"] is True
        assert restored["open"] is True
        roles = [item["role"] for item in restored["messages"]]
        assert roles == ["user", "assistant"]
        assert "SAP" in restored["messages"][1]["content"]
