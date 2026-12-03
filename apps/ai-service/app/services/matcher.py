"""字段匹配服务：构造 Prompt、调用 Provider、契约与白名单双重校验。"""

from __future__ import annotations

import json
from typing import Any

from pydantic import ValidationError

from app.config import Settings
from app.errors import ai_invalid_output, ai_offline, ai_timeout
from app.prompts import MATCH_JSON_SCHEMA, MATCH_SYSTEM, build_match_user, build_repair_user
from app.providers.base import ModelProvider, ProviderError, ProviderOutputError
from app.schemas import MatchRequest, MatchResponse, MatchSuggestion, Usage


def _map_provider_error(error: ProviderError):
    if error.kind == "timeout":
        return ai_timeout()
    return ai_offline(error.message)


def _describe_validation(error: ValidationError) -> str:
    first = error.errors()[0] if error.errors() else None
    if first is None:
        return "结构校验失败"
    location = ".".join(str(item) for item in first.get("loc", ()))
    return f"{location}: {first.get('msg', 'invalid')}"


def _whitelist_problems(
    response: MatchResponse, field_ids: set[str], evidence_ids: set[str]
) -> list[str]:
    problems: list[str] = []
    seen: set[str] = set()
    for match in response.matches:
        if match.field_id not in field_ids:
            problems.append(f"未知 fieldId: {match.field_id}")
        if match.field_id in seen:
            problems.append(f"重复 fieldId: {match.field_id}")
        seen.add(match.field_id)
        if match.evidence_id is not None and match.evidence_id not in evidence_ids:
            problems.append(f"未知 evidenceId: {match.evidence_id}")
        for alternate in match.alternates:
            if alternate.evidence_id not in evidence_ids:
                problems.append(f"未知 alternate evidenceId: {alternate.evidence_id}")
    for item in response.unmatched:
        if item.field_id not in field_ids:
            problems.append(f"未知 unmatched fieldId: {item.field_id}")
    return problems[:5]


def _dedupe(matches: list[MatchSuggestion], limit: int) -> list[MatchSuggestion]:
    best: dict[str, MatchSuggestion] = {}
    for match in matches:
        current = best.get(match.field_id)
        if current is None or match.confidence > current.confidence:
            best[match.field_id] = match
    return sorted(best.values(), key=lambda item: item.field_id)[:limit]


async def match_fields(
    request: MatchRequest,
    provider: ModelProvider,
    settings: Settings,
    trace_id: str,
) -> MatchResponse:
    field_ids = {field.field_id for field in request.fields}
    evidence_ids = {item.evidence_id for item in request.evidence}
    user = build_match_user(request)

    prompt_tokens = 0
    completion_tokens = 0
    last_error = "未知错误"
    attempts = 2

    for attempt in range(attempts):
        prompt = user if attempt == 0 else build_repair_user(user, last_error)
        try:
            result = await provider.complete_json(
                system=MATCH_SYSTEM,
                user=prompt,
                json_schema=MATCH_JSON_SCHEMA,
                model=settings.model,
                max_tokens=settings.max_output_tokens,
            )
        except ProviderOutputError as error:
            last_error = f"输出无法解析: {error}"
            continue
        except ProviderError as error:
            raise _map_provider_error(error) from error

        prompt_tokens += result.prompt_tokens
        completion_tokens += result.completion_tokens

        try:
            raw: Any = json.loads(result.text)
            response = MatchResponse(
                matches=raw.get("matches", []),
                unmatched=raw.get("unmatched", []),
                model=result.model,
                provider=provider.name,
                usage=Usage(prompt_tokens=prompt_tokens, completion_tokens=completion_tokens),
                degraded=False,
                trace_id=trace_id,
            )
        except (ValueError, ValidationError, AttributeError) as error:
            last_error = (
                _describe_validation(error)
                if isinstance(error, ValidationError)
                else f"JSON 结构错误: {error}"
            )
            continue

        problems = _whitelist_problems(response, field_ids, evidence_ids)
        if problems:
            last_error = "白名单校验失败: " + "; ".join(problems)
            continue

        response.matches = _dedupe(
            response.matches, settings.max_fields * request.options.max_suggestions_per_field
        )
        return response

    raise ai_invalid_output("模型返回不符合契约，已重试 1 次", {"reason": last_error})
