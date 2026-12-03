"""字段匹配端到端（Provider 为替身）。"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import jsonschema
import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.providers.fake import FakeProvider
from app.providers.registry import get_provider
from tests.helpers import StubProvider, field_payload, match_request

SCHEMA = json.loads(
    (Path(__file__).resolve().parents[3] / "packages/shared/schema/match-response.schema.json").read_text(
        encoding="utf-8"
    )
)


def _match(client: TestClient, payload: dict[str, Any]) -> Any:
    return client.post("/v1/match/fields", json=payload)


def test_valid_response_matches_shared_schema(client_factory) -> None:
    client = client_factory(FakeProvider())
    response = _match(client, match_request(fields=2, evidence=2))
    assert response.status_code == 200
    body = response.json()
    jsonschema.validate(instance=body, schema=SCHEMA)
    assert len(body["matches"]) == 2
    assert body["provider"] == "fake"
    assert body["degraded"] is False
    assert body["traceId"]


def test_evidence_ids_come_from_request(client_factory) -> None:
    client = client_factory(FakeProvider())
    payload = match_request(fields=3, evidence=2)
    body = _match(client, payload).json()
    allowed = {item["evidenceId"] for item in payload["evidence"]}
    assert {match["evidenceId"] for match in body["matches"]} <= allowed


def test_unknown_evidence_id_is_rejected(client_factory) -> None:
    client = client_factory(FakeProvider("invalid-evidence"))
    response = _match(client, match_request())
    assert response.status_code == 502
    error = response.json()["error"]
    assert error["code"] == "E_AI_INVALID_OUTPUT"
    assert "evidenceId" in error["details"]["reason"]


def test_unparseable_output_degrades(client_factory) -> None:
    client = client_factory(FakeProvider("invalid-json"))
    response = _match(client, match_request())
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "E_AI_INVALID_OUTPUT"


def test_unknown_field_id_is_rejected(client_factory) -> None:
    body = {
        "matches": [
            {
                "fieldId": "f_unknown999",
                "evidenceId": "ev_test0000",
                "confidence": 0.9,
                "reasonCode": "SEMANTIC",
                "alternates": [],
            }
        ],
        "unmatched": [],
    }
    client = client_factory(StubProvider(json_text=json.dumps(body)))
    response = _match(client, match_request())
    assert response.status_code == 502
    assert "fieldId" in response.json()["error"]["details"]["reason"]


def test_too_many_alternates_is_rejected(client_factory) -> None:
    body = {
        "matches": [
            {
                "fieldId": "f_test0000",
                "evidenceId": "ev_test0000",
                "confidence": 0.9,
                "reasonCode": "SEMANTIC",
                "alternates": [
                    {"evidenceId": "ev_test0000", "confidence": 0.5},
                    {"evidenceId": "ev_test0001", "confidence": 0.4},
                    {"evidenceId": "ev_test0001", "confidence": 0.3},
                ],
            }
        ],
        "unmatched": [],
    }
    client = client_factory(StubProvider(json_text=json.dumps(body)))
    response = _match(client, match_request())
    assert response.status_code == 502


def test_token_required_when_configured(client_factory, monkeypatch) -> None:
    monkeypatch.setenv("JOBPILOT_TOKEN", "s3cret-token")
    get_settings.cache_clear()
    get_provider.cache_clear()

    client = client_factory(FakeProvider())
    assert _match(client, match_request()).status_code == 401

    ok = client.post(
        "/v1/match/fields",
        json=match_request(),
        headers={"X-JobPilot-Token": "s3cret-token"},
    )
    assert ok.status_code == 200


def test_duplicate_field_id_is_rejected(client_factory) -> None:
    duplicate = {
        "matches": [
            {
                "fieldId": "f_test0000",
                "evidenceId": "ev_test0000",
                "confidence": 0.9,
                "reasonCode": "SEMANTIC",
                "alternates": [],
            },
            {
                "fieldId": "f_test0000",
                "evidenceId": "ev_test0001",
                "confidence": 0.8,
                "reasonCode": "SEMANTIC",
                "alternates": [],
            },
        ],
        "unmatched": [],
    }
    client = client_factory(StubProvider(json_text=json.dumps(duplicate)))
    response = _match(client, match_request())
    assert response.status_code == 502


def test_invalid_payload_shape(client: TestClient) -> None:
    response = client.post("/v1/match/fields", json={"locale": "zh-CN"})
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "E_INVALID_REQUEST"


def test_field_count_limit(client_factory) -> None:
    client = client_factory(FakeProvider())
    payload = match_request(fields=201, evidence=1)
    response = _match(client, payload)
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "E_INVALID_REQUEST"


@pytest.mark.parametrize("label", ["姓名", "毕业院校", "期望薪资"])
def test_labels_survive_round_trip(client_factory, label: str) -> None:
    client = client_factory(FakeProvider())
    payload = match_request(fields=1, evidence=1)
    payload["fields"][0] = field_payload(0, label)
    body = _match(client, payload).json()
    assert body["matches"][0]["fieldId"] == "f_test0000"


def test_fifty_fields_complete_quickly(client_factory) -> None:
    import time

    client = client_factory(FakeProvider())
    payload = match_request(fields=50, evidence=20)
    started = time.perf_counter()
    response = _match(client, payload)
    elapsed = time.perf_counter() - started

    assert response.status_code == 200
    assert len(response.json()["matches"]) == 50
    # 仅测管道开销；真实 14B 模型延迟不在 CI 范围。
    assert elapsed < 0.5, f"50 字段管道耗时 {elapsed:.3f}s"
