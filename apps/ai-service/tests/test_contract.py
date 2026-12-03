"""契约测试：Pydantic 模型与 packages/shared 的 JSON Schema 对齐。"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from app.schemas import (
    EvidenceItem,
    FieldConstraints,
    FieldDescriptor,
    FieldOption,
    GenerateRequest,
    GenerateResponse,
    MatchOptions,
    MatchRequest,
    MatchResponse,
    MatchSuggestion,
)

SCHEMA_DIR = Path(__file__).resolve().parents[3] / "packages" / "shared" / "schema"


def load(name: str) -> dict:
    return json.loads((SCHEMA_DIR / f"{name}.schema.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize(
    ("model", "schema_name"),
    [
        (MatchRequest, "match-request"),
        (MatchResponse, "match-response"),
        (GenerateRequest, "generate-request"),
        (GenerateResponse, "generate-response"),
    ],
)
def test_top_level_fields_match(model: type, schema_name: str) -> None:
    shared = load(schema_name)
    generated = model.model_json_schema(by_alias=True)

    assert set(generated["properties"]) == set(shared["properties"])
    assert set(generated.get("required", [])) == set(shared.get("required", []))


@pytest.mark.parametrize(
    ("model", "schema_name", "pointer"),
    [
        (FieldDescriptor, "match-request", ("properties", "fields", "items")),
        (EvidenceItem, "match-request", ("properties", "evidence", "items")),
        (MatchOptions, "match-request", ("properties", "options")),
        (FieldOption, "match-request", ("properties", "fields", "items", "properties", "options", "items")),
        (FieldConstraints, "match-request", ("properties", "fields", "items", "properties", "constraints")),
        (MatchSuggestion, "match-response", ("properties", "matches", "items")),
        (MatchResponse, "match-response", ()),
    ],
)
def test_nested_objects_match(model: type, schema_name: str, pointer: tuple[str, ...]) -> None:
    node = load(schema_name)
    for key in pointer:
        node = node[key]

    generated = model.model_json_schema(by_alias=True)
    assert set(generated["properties"]) == set(node["properties"]), (
        f"字段不一致: {set(generated['properties']) ^ set(node['properties'])}"
    )
    assert set(generated.get("required", [])) == set(node.get("required", [])), (
        f"必填不一致: {set(generated.get('required', [])) ^ set(node.get('required', []))}"
    )
    assert node.get("additionalProperties") is False


def test_match_reason_enum_matches() -> None:
    shared = load("match-response")
    reason = shared["properties"]["matches"]["items"]["properties"]["reasonCode"]["enum"]
    assert reason == ["EXACT_LABEL", "SEMANTIC", "CONTEXT", "HISTORY", "NONE"]


def test_generation_flags_match() -> None:
    shared = load("generate-response")
    flags = shared["properties"]["flags"]["items"]["enum"]
    assert flags == ["NEEDS_REVIEW", "TRUNCATED", "TEMPLATE_FALLBACK"]


def test_field_id_pattern_matches() -> None:
    shared = load("match-request")
    pattern = shared["properties"]["fields"]["items"]["properties"]["fieldId"]["pattern"]
    assert pattern == r"^f_[a-z0-9]{4,32}$"
