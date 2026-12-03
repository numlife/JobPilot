"""OpenAI 兼容 Provider：覆盖 OpenAI、Ollama、LM Studio、vLLM、DeepSeek 等。"""

from __future__ import annotations

import asyncio
import json
from typing import Any

import httpx

from app.providers.base import (
    CompletionResult,
    ProviderError,
    ProviderOutputError,
)


def extract_json(text: str) -> dict[str, Any]:
    """从模型输出中提取 JSON 对象，容忍代码块包裹与前后噪声。"""
    cleaned = text.strip()
    if cleaned.startswith("```"):
        lines = [line for line in cleaned.splitlines() if not line.strip().startswith("```")]
        cleaned = "\n".join(lines).strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end <= start:
        raise ProviderOutputError("输出中没有 JSON 对象")
    snippet = cleaned[start : end + 1]
    try:
        value = json.loads(snippet)
    except json.JSONDecodeError as error:
        raise ProviderOutputError(f"JSON 解析失败: {error.msg}") from error
    if not isinstance(value, dict):
        raise ProviderOutputError("顶层 JSON 必须是对象")
    return value


class OpenAICompatibleProvider:
    name = "openai_compatible"

    def __init__(
        self,
        *,
        base_url: str,
        api_key: str,
        model: str,
        timeout_sec: float,
        max_tokens: int = 2048,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.model = model
        self.timeout_sec = timeout_sec
        self.max_tokens = max_tokens
        self._client = client

    def _headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json", "Accept": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        return headers

    async def _client_or_create(self) -> tuple[httpx.AsyncClient, bool]:
        if self._client is not None:
            return self._client, False
        return httpx.AsyncClient(timeout=self.timeout_sec), True

    async def _post(self, payload: dict[str, Any]) -> dict[str, Any]:
        client, owned = await self._client_or_create()
        try:
            response = await client.post(
                f"{self.base_url}/chat/completions", json=payload, headers=self._headers()
            )
            if response.status_code >= 400:
                raise ProviderError(
                    "http",
                    f"上游返回 {response.status_code}: {response.text[:200]}",
                )
            body = response.json()
            if not isinstance(body, dict):
                raise ProviderError("http", "上游响应不是 JSON 对象")
            return body
        except httpx.TimeoutException as error:
            raise ProviderError("timeout", "上游模型超时") from error
        except httpx.HTTPError as error:
            raise ProviderError("network", f"无法连接上游: {error}") from error
        finally:
            if owned:
                await client.aclose()

    async def _chat(
        self,
        *,
        messages: list[dict[str, str]],
        model: str,
        temperature: float,
        max_tokens: int,
        response_format: dict[str, Any] | None,
    ) -> CompletionResult:
        payload: dict[str, Any] = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens or self.max_tokens,
            "stream": False,
        }
        if response_format is not None:
            payload["response_format"] = response_format

        body = await self._post(payload)
        choices = body.get("choices")
        if not isinstance(choices, list) or not choices:
            raise ProviderError("http", "上游未返回 choices")
        message = choices[0].get("message") if isinstance(choices[0], dict) else None
        content = message.get("content") if isinstance(message, dict) else None
        if not isinstance(content, str):
            raise ProviderError("http", "上游未返回文本内容")
        usage = body.get("usage") if isinstance(body.get("usage"), dict) else {}
        return CompletionResult(
            text=content,
            prompt_tokens=int(usage.get("prompt_tokens") or 0),
            completion_tokens=int(usage.get("completion_tokens") or 0),
            model=str(body.get("model") or model),
        )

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
        strategies: list[dict[str, Any] | None] = [
            {
                "type": "json_schema",
                "json_schema": {"name": "jobpilot_match", "schema": json_schema, "strict": True},
            },
            {"type": "json_object"},
            None,
        ]
        last_error: Exception | None = None
        for attempt in range(2):
            for strategy in strategies:
                try:
                    result = await self._chat(
                        messages=[
                            {"role": "system", "content": system},
                            {"role": "user", "content": user},
                        ],
                        model=model,
                        temperature=temperature,
                        max_tokens=max_tokens,
                        response_format=strategy,
                    )
                    parsed = extract_json(result.text)
                    return CompletionResult(
                        text=json.dumps(parsed, ensure_ascii=False),
                        prompt_tokens=result.prompt_tokens,
                        completion_tokens=result.completion_tokens,
                        model=result.model,
                    )
                except ProviderOutputError as error:
                    last_error = error
                    continue
                except ProviderError as error:
                    if error.kind == "http" and "response_format" in error.message:
                        last_error = error
                        continue
                    if error.kind in {"network", "timeout"} and attempt == 1:
                        raise
                    last_error = error
                    if error.kind in {"network", "timeout"}:
                        await asyncio.sleep(0.3)
                    break
        raise ProviderOutputError(str(last_error) if last_error is not None else "模型输出不合法")

    async def complete_text(
        self,
        *,
        system: str,
        user: str,
        model: str,
        temperature: float = 0.3,
        max_tokens: int = 2048,
    ) -> CompletionResult:
        return await self._chat(
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            model=model,
            temperature=temperature,
            max_tokens=max_tokens,
            response_format=None,
        )

    async def health(self) -> dict[str, Any]:
        try:
            client, owned = await self._client_or_create()
            try:
                response = await client.get(f"{self.base_url}/models", headers=self._headers())
            finally:
                if owned:
                    await client.aclose()
            return {"reachable": response.status_code < 500, "status": response.status_code}
        except httpx.HTTPError as error:
            return {"reachable": False, "status": None, "error": str(error)[:120]}

    async def list_models(self) -> list[str]:
        client, owned = await self._client_or_create()
        try:
            response = await client.get(f"{self.base_url}/models", headers=self._headers())
            if response.status_code >= 400:
                return [self.model]
            body = response.json()
            data = body.get("data") if isinstance(body, dict) else None
            if not isinstance(data, list):
                return [self.model]
            models = [item.get("id") for item in data if isinstance(item, dict)]
            return [str(item) for item in models if item] or [self.model]
        except (httpx.HTTPError, ValueError):
            return [self.model]
        finally:
            if owned:
                await client.aclose()
