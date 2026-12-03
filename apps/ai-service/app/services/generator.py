"""生成服务：证据约束、字数压缩、新事实断言与模板兜底。"""

from __future__ import annotations

import re

from app.config import Settings
from app.errors import ai_invalid_output, ai_offline, ai_timeout, no_evidence
from app.prompts import GENERATE_SYSTEM, build_generate_user
from app.providers.base import ModelProvider, ProviderError, ProviderOutputError
from app.schemas import GenerateRequest, GenerateResponse, Usage
from app.services.claims import find_new_claims

_FENCE = re.compile(r"^```[a-zA-Z]*\n|```$", re.MULTILINE)
_SPACES = re.compile(r"\n{3,}")


def clean_output(text: str) -> str:
    cleaned = _FENCE.sub("", text).strip()
    cleaned = cleaned.replace("\r\n", "\n")
    cleaned = _SPACES.sub("\n\n", cleaned)
    return cleaned.strip()


def _map_provider_error(error: ProviderError):
    if error.kind == "timeout":
        return ai_timeout()
    return ai_offline(error.message)


def _used_evidence(text: str, request: GenerateRequest) -> list[str]:
    used: list[str] = []
    for item in request.evidence:
        segments = [part.strip() for part in re.split(r"[，。；、\s]+", item.text) if len(part.strip()) >= 4]
        if any(segment in text for segment in segments):
            used.append(item.evidence_id)
    return used[:12]


def _template_fallback(request: GenerateRequest) -> str:
    """证据外内容无法避免时，退回到最保守的原文拼接。"""
    base = request.evidence[0].text
    _, _, after = base.partition("：")
    candidate = after if len(after) >= 4 else base
    return candidate[: request.constraints.max_chars]


async def generate_text(
    request: GenerateRequest,
    provider: ModelProvider,
    settings: Settings,
) -> GenerateResponse:
    if not request.evidence:
        raise no_evidence()

    user = build_generate_user(request)
    prompt_tokens = 0
    completion_tokens = 0
    flags: list[str] = []

    try:
        result = await provider.complete_text(
            system=GENERATE_SYSTEM,
            user=user,
            model=settings.model,
            max_tokens=settings.max_output_tokens,
        )
    except ProviderError as error:
        raise _map_provider_error(error) from error
    except ProviderOutputError as error:
        raise ai_invalid_output(str(error)) from error

    prompt_tokens += result.prompt_tokens
    completion_tokens += result.completion_tokens
    text = clean_output(result.text)
    if text == "":
        raise ai_invalid_output("模型返回空内容")

    max_chars = request.constraints.max_chars
    if len(text) > max_chars:
        try:
            compressed = await provider.complete_text(
                system=GENERATE_SYSTEM,
                user=user + f"\n\n请在不新增事实的前提下压缩到 {max_chars} 字以内，只输出正文。",
                model=settings.model,
                temperature=0.2,
                max_tokens=max(min(max_chars, 512), 256),
            )
            prompt_tokens += compressed.prompt_tokens
            completion_tokens += compressed.completion_tokens
            shortened = clean_output(compressed.text)
            if 0 < len(shortened) <= max_chars:
                text = shortened
            else:
                text = text[:max_chars]
                flags.append("TRUNCATED")
        except (ProviderError, ProviderOutputError):
            text = text[:max_chars]
            flags.append("TRUNCATED")

    claims = find_new_claims(text, [item.text for item in request.evidence])
    confidence = 0.75
    if claims:
        text = _template_fallback(request)
        flags.append("TEMPLATE_FALLBACK")
        confidence = 0.35

    flags.append("NEEDS_REVIEW")

    return GenerateResponse(
        text=text,
        used_evidence_ids=_used_evidence(text, request),
        confidence=confidence,
        flags=list(dict.fromkeys(flags)),
        usage=Usage(prompt_tokens=prompt_tokens, completion_tokens=completion_tokens),
    )
