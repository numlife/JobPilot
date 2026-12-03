"""离线 Provider：无模型时用于联调与自动化测试，绝不用于生产匹配质量评估。"""

from __future__ import annotations

import json
import re
from typing import Any

from app.providers.base import CompletionResult, ProviderOutputError

_DATA_BLOCK = re.compile(r"<data>\n(.*)\n</data>", re.DOTALL)


def _payload(user: str) -> dict[str, Any]:
    matched = _DATA_BLOCK.search(user)
    if matched is None:
        raise ProviderOutputError("缺少数据块")
    return json.loads(matched.group(1))


class FakeProvider:
    """确定性替身：按顺序把证据分配给字段，模拟「结构合法但语义一般」的输出。

    mode:
      - valid：合法输出
      - invalid-evidence：返回输入中不存在的 evidenceId（用于测试白名单校验）
      - invalid-json：直接抛输出错误（用于测试降级）
    """

    name = "fake"

    def __init__(self, mode: str = "valid") -> None:
        self.mode = mode

    async def health(self) -> dict[str, Any]:
        return {"reachable": True, "status": 200}

    async def list_models(self) -> list[str]:
        return ["fake-model"]

    async def complete_json(
        self,
        *,
        system: str,
        user: str,
        json_schema: dict[str, Any],
        model: str,
        temperature: float = 0.1,
        max_tokens: int = 2048,
    ) -> CompletionResult:
        if self.mode == "invalid-json":
            raise ProviderOutputError("fake: 输出不是 JSON")

        payload = _payload(user)
        fields = payload.get("fields", [])
        evidence = payload.get("evidence", [])
        matches: list[dict[str, Any]] = []
        unmatched: list[dict[str, Any]] = []

        for index, field in enumerate(fields):
            if not evidence:
                unmatched.append({"fieldId": field["fieldId"], "reasonCode": "NO_EVIDENCE"})
                continue
            if self.mode == "invalid-evidence":
                evidence_id = "ev_notallowed"
            else:
                evidence_id = evidence[index % len(evidence)]["evidenceId"]
            matches.append(
                {
                    "fieldId": field["fieldId"],
                    "evidenceId": evidence_id,
                    "confidence": 0.72,
                    "reasonCode": "SEMANTIC",
                    "alternates": [],
                }
            )

        body = {"matches": matches, "unmatched": unmatched}
        return CompletionResult(
            text=json.dumps(body, ensure_ascii=False),
            prompt_tokens=100,
            completion_tokens=50,
            model=model,
        )

    async def complete_text(
        self,
        *,
        system: str,
        user: str,
        model: str,
        temperature: float = 0.3,
        max_tokens: int = 2048,
    ) -> CompletionResult:
        payload = _payload(user)
        evidence = payload.get("evidence", [])
        max_chars = int(payload.get("constraints", {}).get("maxChars") or 300)
        base = evidence[0]["text"] if evidence else ""
        text = base[:max_chars]
        return CompletionResult(
            text=text,
            prompt_tokens=80,
            completion_tokens=len(text),
            model=model,
        )
