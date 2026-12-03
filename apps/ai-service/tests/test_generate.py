"""生成服务：字数、证据约束与新事实拦截。"""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.providers.fake import FakeProvider
from tests.helpers import StubProvider, generate_request


def test_fake_generation_keeps_evidence_only(client_factory) -> None:
    client = client_factory(FakeProvider())
    response = client.post("/v1/generate/text", json=generate_request("姓名：张三，求职意向：后端开发"))
    assert response.status_code == 200
    body = response.json()
    assert body["text"].startswith("姓名")
    assert "NEEDS_REVIEW" in body["flags"]
    assert body["usedEvidenceIds"] == ["ev_test0000"]


def test_new_claims_fall_back_to_template(client_factory) -> None:
    invented = "我在阿里巴巴公司带领 500 人团队，2021 年获得博士学位。"
    client = client_factory(StubProvider(text=invented))
    response = client.post("/v1/generate/text", json=generate_request("技能：Go、Python"))
    assert response.status_code == 200
    body = response.json()
    assert "TEMPLATE_FALLBACK" in body["flags"]
    assert "阿里巴巴" not in body["text"]
    assert body["confidence"] <= 0.4


def test_overlong_output_is_truncated(client_factory) -> None:
    long_text = "很长的内容" * 200
    client = client_factory(StubProvider(text=long_text))
    payload = generate_request("姓名：张三")
    payload["constraints"]["maxChars"] = 50
    response = client.post("/v1/generate/text", json=payload)
    assert response.status_code == 200
    body = response.json()
    assert len(body["text"]) <= 50
    assert "TRUNCATED" in body["flags"]


def test_empty_evidence_returns_422(client_factory) -> None:
    client = client_factory(FakeProvider())
    payload = generate_request()
    payload["evidence"] = []
    response = client.post("/v1/generate/text", json=payload)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "E_NO_EVIDENCE"


def test_provider_failure_maps_to_503(client_factory) -> None:
    from app.providers.base import ProviderError

    class OfflineProvider(StubProvider):
        async def complete_text(self, **kwargs):  # type: ignore[no-untyped-def]
            raise ProviderError("network", "无法连接上游")

    client = client_factory(OfflineProvider())
    response = client.post("/v1/generate/text", json=generate_request())
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "E_AI_OFFLINE"
