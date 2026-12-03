"""Provider 注册表：新增提供商 = 新增类 + 一行注册，不改 API 层。"""

from __future__ import annotations

from functools import lru_cache

from app.config import Settings, get_settings
from app.providers.base import ModelProvider
from app.providers.fake import FakeProvider
from app.providers.openai_compatible import OpenAICompatibleProvider


def build_provider(settings: Settings) -> ModelProvider:
    if settings.provider == "fake":
        return FakeProvider()
    if settings.provider in {"openai_compatible", "ollama", "lmstudio", "vllm"}:
        return OpenAICompatibleProvider(
            base_url=settings.base_url,
            api_key=settings.api_key,
            model=settings.model,
            timeout_sec=settings.timeout_sec,
            max_tokens=settings.max_output_tokens,
        )
    raise ValueError(f"未知 provider: {settings.provider}")


@lru_cache(maxsize=1)
def get_provider() -> ModelProvider:
    return build_provider(get_settings())
