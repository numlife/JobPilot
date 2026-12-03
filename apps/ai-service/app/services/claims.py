"""生成内容的「无新事实」断言。

严格程度取舍：
- 数字/年份：≥3 位数字或百分比必须在证据中出现，否则判为新事实（避免 2 人、3 年这类枚举误报）。
- 英文专有名词：≥3 个字母，忽略通用技术缩写。
- 中文机构名：命中「公司/大学/学院/集团/研究院/实验室」后缀且整词未出现在证据中。
"""

from __future__ import annotations

import re

_NUMBER = re.compile(r"\d{2,}(?:\.\d+)?%?")
_LATIN = re.compile(r"[A-Za-z][A-Za-z0-9+#.\-]{2,}")
_ORG = re.compile(r"[\u4e00-\u9fa5]{2,10}(?:公司|大学|学院|集团|研究院|实验室)")

_GENERIC_LATIN = {
    "api",
    "json",
    "http",
    "https",
    "sql",
    "html",
    "css",
    "pdf",
    "docx",
    "ai",
    "sdk",
    "ui",
    "ux",
    "ci",
    "cd",
    "gpu",
    "cpu",
}


def find_new_claims(text: str, evidence_texts: list[str]) -> list[str]:
    corpus = "\n".join(evidence_texts)
    lowered = corpus.lower()
    claims: list[str] = []

    for match in _NUMBER.finditer(text):
        token = match.group(0)
        if token in corpus:
            continue
        digits = token.rstrip("%").split(".")[0]
        if token.endswith("%") or len(digits) >= 3:
            claims.append(token)

    for match in _LATIN.finditer(text):
        token = match.group(0)
        if token.lower() in _GENERIC_LATIN or token.lower() in lowered:
            continue
        claims.append(token)

    for match in _ORG.finditer(text):
        token = match.group(0)
        if token not in corpus:
            claims.append(token)

    seen: set[str] = set()
    unique: list[str] = []
    for claim in claims:
        if claim not in seen:
            seen.add(claim)
            unique.append(claim)
    return unique[:10]
