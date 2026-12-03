"""/health 与 /v1/models。"""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_health_is_public_and_minimal(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["provider"] == "fake"
    assert "version" in body
    assert "uptimeSec" in body
    # 不得包含任何用户数据
    assert not {"fields", "evidence", "matches", "profile"} & set(body)


def test_models_returns_list(client: TestClient) -> None:
    response = client.get("/v1/models")
    assert response.status_code == 200
    body = response.json()
    assert body["provider"] == "fake"
    assert body["models"] == ["fake-model"]


def test_embed_is_reserved(client: TestClient) -> None:
    response = client.post("/v1/embed", json={})
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "E_NOT_FOUND"


def test_trace_id_is_echoed(client: TestClient) -> None:
    response = client.post(
        "/v1/match/fields",
        json={
            "locale": "zh-CN",
            "mode": "form",
            "fields": [
                {
                    "fieldId": "f_test0000",
                    "label": "姓名",
                    "control": "text",
                    "required": True,
                    "maxLength": None,
                    "options": [],
                    "section": None,
                    "context": None,
                    "autocomplete": None,
                    "constraints": {"pattern": None, "min": None, "max": None},
                    "hasValue": False,
                    "index": 0,
                }
            ],
            "evidence": [],
            "options": {"maxSuggestionsPerField": 2, "allowCompose": False},
        },
        headers={"X-Trace-Id": "trace-abc_123"},
    )
    assert response.status_code == 200
    assert response.json()["traceId"] == "trace-abc_123"
