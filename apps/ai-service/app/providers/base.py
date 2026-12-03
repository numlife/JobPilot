"""统一 Provider 接口。新增模型只需实现本协议并在 registry 注册。"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Protocol


@dataclass(slots=True)
class CompletionResult:
    text: str
    prompt_tokens: int
    completion_tokens: int
    model: str


class ProviderError(Exception):
    """底层 Provider 失败。kind 决定映射到哪个 API 错误码。"""

    def __init__(self, kind: str, message: str) -> None:
        super().__init__(message)
        self.kind = kind
        self.message = message


class ProviderOutputError(Exception):
    """模型输出无法解析为 JSON。"""


class ModelProvider(Protocol):
    name: str

    async def health(self) -> dict[str, Any]: ...

    async def list_models(self) -> list[str]: ...

    async def complete_json(
        self,
        *,
        system: str,
        user: str,
        json_schema: dict[str, Any],
        model: str,
        temperature: float = 0.1,
        max_tokens: int = 2048,
    ) -> CompletionResult: ...

    async def complete_text(
        self,
        *,
        system: str,
        user: str,
        model: str,
        temperature: float = 0.3,
        max_tokens: int = 2048,
    ) -> CompletionResult: ...
