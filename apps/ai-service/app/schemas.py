"""Pydantic 契约，字段与 packages/shared 的 Zod schema 一一对应。"""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

FIELD_CONTROLS = Literal[
    "text",
    "textarea",
    "select",
    "radio",
    "checkbox",
    "date",
    "contenteditable",
    "custom-select",
]

LABEL_SOURCES = Literal["label", "aria", "placeholder", "nearby", "name", "fallback"]

MATCH_REASON_CODES = Literal["EXACT_LABEL", "SEMANTIC", "CONTEXT", "HISTORY", "NONE"]

UNMATCHED_REASON_CODES = Literal["NO_EVIDENCE", "TYPE_MISMATCH", "AMBIGUOUS", "NO_CANDIDATE"]

EVIDENCE_KINDS = Literal[
    "basic",
    "education",
    "work",
    "project",
    "skill",
    "certificate",
    "award",
    "jobIntent",
    "qa",
]

GENERATION_TASKS = Literal[
    "project_intro",
    "research_intro",
    "self_evaluation",
    "motivation",
    "job_question_answer",
    "cover_letter_snippet",
]

GENERATION_FLAGS = Literal["NEEDS_REVIEW", "TRUNCATED", "TEMPLATE_FALLBACK"]

FIELD_ID_PATTERN = r"^f_[a-z0-9]{4,32}$"
EVIDENCE_ID_PATTERN = r"^ev_[a-z0-9]{4,24}$"


class CamelModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        extra="forbid",
    )


class FieldOption(CamelModel):
    value: str = Field(max_length=200)
    label: str = Field(max_length=200)


class FieldConstraints(CamelModel):
    pattern: str | None = Field(max_length=500)
    min: float | None
    max: float | None


class FieldDescriptor(CamelModel):
    field_id: str = Field(pattern=FIELD_ID_PATTERN)
    label: str = Field(min_length=1, max_length=200)
    control: FIELD_CONTROLS
    input_type: str | None = Field(default=None, max_length=40)
    name_hint: str | None = Field(default=None, max_length=80)
    label_source: LABEL_SOURCES | None = None
    required: bool
    max_length: int | None = Field(ge=1, le=20000)
    options: list[FieldOption] = Field(max_length=200)
    section: str | None = Field(max_length=120)
    context: str | None = Field(max_length=240)
    autocomplete: str | None = Field(max_length=60)
    constraints: FieldConstraints
    has_value: bool
    index: int = Field(ge=0, le=1000)


class EvidenceItem(CamelModel):
    evidence_id: str = Field(pattern=EVIDENCE_ID_PATTERN)
    text: str = Field(min_length=1, max_length=300)
    kind: EVIDENCE_KINDS
    tags: list[Annotated[str, Field(max_length=40)]] = Field(max_length=12)
    char_count: int = Field(ge=0, le=300)


class MatchOptions(CamelModel):
    max_suggestions_per_field: int = Field(ge=1, le=3)
    allow_compose: bool


class MatchRequest(CamelModel):
    locale: Literal["zh-CN"]
    mode: Literal["form", "questionnaire"]
    fields: list[FieldDescriptor] = Field(min_length=1, max_length=200)
    evidence: list[EvidenceItem] = Field(max_length=40)
    options: MatchOptions


class Alternate(CamelModel):
    evidence_id: str = Field(pattern=EVIDENCE_ID_PATTERN)
    confidence: float = Field(ge=0, le=1)


class MatchSuggestion(CamelModel):
    field_id: str = Field(pattern=FIELD_ID_PATTERN)
    evidence_id: str | None = Field(pattern=EVIDENCE_ID_PATTERN)
    confidence: float = Field(ge=0, le=1)
    reason_code: MATCH_REASON_CODES
    alternates: list[Alternate] = Field(max_length=2)


class UnmatchedField(CamelModel):
    field_id: str = Field(pattern=FIELD_ID_PATTERN)
    reason_code: UNMATCHED_REASON_CODES


class Usage(CamelModel):
    prompt_tokens: int = Field(ge=0)
    completion_tokens: int = Field(ge=0)


class MatchResponse(CamelModel):
    matches: list[MatchSuggestion] = Field(max_length=200)
    unmatched: list[UnmatchedField] = Field(max_length=200)
    model: str = Field(max_length=120)
    provider: str = Field(max_length=60)
    usage: Usage
    degraded: bool
    trace_id: str = Field(min_length=1, max_length=64)


class GenerateConstraints(CamelModel):
    max_chars: int = Field(ge=1, le=5000)
    language: Literal["zh-CN"]
    tone: Literal["professional", "concise", "warm"]


class ProfileMeta(CamelModel):
    degree: str | None = Field(max_length=40)
    major: str | None = Field(max_length=80)


class GenerateRequest(CamelModel):
    task: GENERATION_TASKS
    question: str = Field(min_length=1, max_length=1000)
    constraints: GenerateConstraints
    # Zod 契约要求 ≥1；此处放宽到 0，让服务能返回更精确的 E_NO_EVIDENCE(422)。
    evidence: list[EvidenceItem] = Field(max_length=12)
    profile_meta: ProfileMeta


class GenerateResponse(CamelModel):
    text: str = Field(min_length=1, max_length=8000)
    used_evidence_ids: list[str] = Field(max_length=12)
    confidence: float = Field(ge=0, le=1)
    flags: list[GENERATION_FLAGS] = Field(max_length=3)
    usage: Usage
