"""结构化错误。任何失败都必须返回 §6.2 的 JSON，不允许 200 + 空结果。"""

from __future__ import annotations

from typing import Any


class ApiError(Exception):
    def __init__(
        self,
        code: str,
        message: str,
        status_code: int,
        *,
        retryable: bool = False,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.retryable = retryable
        self.details = details or {}

    def payload(self, trace_id: str) -> dict[str, Any]:
        error: dict[str, Any] = {
            "code": self.code,
            "message": self.message,
            "retryable": self.retryable,
            "traceId": trace_id,
        }
        if self.details:
            error["details"] = self.details
        return {"error": error}


def invalid_request(message: str, details: dict[str, Any] | None = None) -> ApiError:
    return ApiError("E_INVALID_REQUEST", message, 400, details=details)


def ai_offline(message: str) -> ApiError:
    return ApiError("E_AI_OFFLINE", message, 503)


def ai_timeout(message: str = "模型响应超时") -> ApiError:
    return ApiError("E_AI_TIMEOUT", message, 504)


def ai_invalid_output(message: str, details: dict[str, Any] | None = None) -> ApiError:
    return ApiError("E_AI_INVALID_OUTPUT", message, 502, details=details)


def no_evidence(message: str = "缺少可用证据，无法生成") -> ApiError:
    return ApiError("E_NO_EVIDENCE", message, 422)
