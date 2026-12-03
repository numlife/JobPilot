"""测试数据构造器与替身 Provider。"""

from __future__ import annotations

from typing import Any

from app.providers.base import CompletionResult, ProviderOutputError


def field_payload(index: int = 0, label: str = "姓名") -> dict[str, Any]:
    return {
        "fieldId": f"f_test{index:04d}",
        "label": label,
        "control": "text",
        "inputType": "text",
        "required": True,
        "maxLength": None,
        "options": [],
        "section": "基本信息",
        "context": None,
        "autocomplete": None,
        "constraints": {"pattern": None, "min": None, "max": None},
        "hasValue": False,
        "index": index,
    }


def evidence_payload(index: int = 0, text: str = "姓名：张三") -> dict[str, Any]:
    return {
        "evidenceId": f"ev_test{index:04d}",
        "text": text,
        "kind": "basic",
        "tags": ["basics", "fullName"],
        "charCount": len(text),
    }


def match_request(fields: int = 2, evidence: int = 2) -> dict[str, Any]:
    return {
        "locale": "zh-CN",
        "mode": "form",
        "fields": [field_payload(index) for index in range(fields)],
        "evidence": [evidence_payload(index) for index in range(evidence)],
        "options": {"maxSuggestionsPerField": 2, "allowCompose": False},
    }


def generate_request(text: str = "姓名：张三") -> dict[str, Any]:
    return {
        "task": "self_evaluation",
        "question": "请用 100 字介绍你自己",
        "constraints": {"maxChars": 100, "language": "zh-CN", "tone": "professional"},
        "evidence": [evidence_payload(0, text)],
        "profileMeta": {"degree": "硕士", "major": "计算机科学与技术"},
    }


class StubProvider:
    """按脚本返回固定文本，用于测试校验与降级。"""

    name = "stub"

    def __init__(self, *, json_text: str | None = None, text: str = "") -> None:
        self.json_text = json_text
        self.text = text
        self.calls = 0

    async def health(self) -> dict[str, Any]:
        return {"reachable": True, "status": 200}

    async def list_models(self) -> list[str]:
        return ["stub-model"]

    async def complete_json(self, **kwargs: Any) -> CompletionResult:
        self.calls += 1
        if self.json_text is None:
            raise ProviderOutputError("stub: no json")
        return CompletionResult(
            text=self.json_text, prompt_tokens=10, completion_tokens=5, model="stub-model"
        )

    async def complete_text(self, **kwargs: Any) -> CompletionResult:
        self.calls += 1
        return CompletionResult(
            text=self.text, prompt_tokens=10, completion_tokens=len(self.text), model="stub-model"
        )
