"""FastAPI 入口。只监听 loopback；请求体不落盘、不入日志。"""

from __future__ import annotations

import logging
import re
import time
import uuid
from typing import Any

from fastapi import Depends, FastAPI, Header, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.errors import ApiError, invalid_request
from app.providers.base import ModelProvider
from app.providers.registry import get_provider
from app.schemas import GenerateRequest, GenerateResponse, MatchRequest, MatchResponse
from app.services.generator import generate_text
from app.services.matcher import match_fields

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("jobpilot")

STARTED_AT = time.time()
_TRACE_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def _trace_id(request: Request) -> str:
    header = request.headers.get("x-trace-id", "")
    return header if _TRACE_PATTERN.match(header) else uuid.uuid4().hex


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="JobPilot AI Service",
        version=settings.version,
        docs_url="/docs",
        redoc_url=None,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "X-JobPilot-Token", "X-Trace-Id"],
    )

    @app.middleware("http")
    async def limit_body(request: Request, call_next):  # type: ignore[no-untyped-def]
        length = request.headers.get("content-length")
        if length is not None and length.isdigit() and int(length) > settings.max_body_bytes:
            return JSONResponse(
                status_code=413,
                content={
                    "error": {
                        "code": "E_PAYLOAD_TOO_LARGE",
                        "message": "请求体超过 256 KiB",
                        "retryable": False,
                        "traceId": _trace_id(request),
                    }
                },
            )
        started = time.perf_counter()
        response = await call_next(request)
        elapsed = (time.perf_counter() - started) * 1000
        logger.info(
            "trace=%s method=%s path=%s status=%s duration_ms=%.0f",
            _trace_id(request),
            request.method,
            request.url.path,
            response.status_code,
            elapsed,
        )
        return response

    @app.exception_handler(ApiError)
    async def handle_api_error(request: Request, error: ApiError) -> JSONResponse:
        trace_id = _trace_id(request)
        logger.warning("trace=%s api_error=%s", trace_id, error.code)
        return JSONResponse(status_code=error.status_code, content=error.payload(trace_id))

    @app.exception_handler(RequestValidationError)
    async def handle_validation(
        request: Request, error: RequestValidationError
    ) -> JSONResponse:
        trace_id = _trace_id(request)
        details = [
            {
                "path": ".".join(str(part) for part in item.get("loc", ())),
                "message": item.get("msg", "invalid"),
            }
            for item in error.errors()[:5]
        ]
        payload = ApiError(
            "E_INVALID_REQUEST", "请求结构非法", 400, details={"fields": details}
        ).payload(trace_id)
        return JSONResponse(status_code=400, content=payload)

    @app.exception_handler(Exception)
    async def handle_unexpected(request: Request, error: Exception) -> JSONResponse:
        trace_id = _trace_id(request)
        logger.exception("trace=%s unhandled: %s", trace_id, type(error).__name__)
        return JSONResponse(
            status_code=500,
            content={
                "error": {
                    "code": "E_INTERNAL",
                    "message": "服务内部错误",
                    "retryable": True,
                    "traceId": trace_id,
                }
            },
        )

    def verify_token(x_jobpilot_token: str | None = Header(default=None)) -> None:
        if settings.token and x_jobpilot_token != settings.token:
            raise ApiError("E_TOKEN_INVALID", "鉴权失败", 401)

    @app.get("/health")
    async def health(provider: ModelProvider = Depends(get_provider)) -> dict[str, Any]:
        # 不探测上游：健康检查必须 <5ms，避免拖慢扩展 popup。
        # 上游可用性由 /v1/models 或实际调用体现。
        return {
            "status": "ok",
            "version": settings.version,
            "provider": provider.name,
            "model": settings.model,
            "uptimeSec": int(time.time() - STARTED_AT),
        }

    @app.get("/v1/models", dependencies=[Depends(verify_token)])
    async def list_models(provider: ModelProvider = Depends(get_provider)) -> dict[str, Any]:
        models = await provider.list_models()
        return {"provider": provider.name, "model": settings.model, "models": models}

    @app.post(
        "/v1/match/fields",
        response_model=MatchResponse,
        dependencies=[Depends(verify_token)],
    )
    async def match_endpoint(
        payload: MatchRequest,
        request: Request,
        provider: ModelProvider = Depends(get_provider),
    ) -> MatchResponse:
        if len(payload.fields) > settings.max_fields:
            raise invalid_request(f"字段数超过上限 {settings.max_fields}")
        if len(payload.evidence) > settings.max_evidence:
            raise invalid_request(f"证据数超过上限 {settings.max_evidence}")
        return await match_fields(payload, provider, settings, _trace_id(request))

    @app.post(
        "/v1/generate/text",
        response_model=GenerateResponse,
        dependencies=[Depends(verify_token)],
    )
    async def generate_endpoint(
        payload: GenerateRequest,
        provider: ModelProvider = Depends(get_provider),
    ) -> GenerateResponse:
        return await generate_text(payload, provider, settings)

    @app.post("/v1/embed", dependencies=[Depends(verify_token)])
    async def embed_endpoint() -> dict[str, Any]:
        raise ApiError("E_NOT_FOUND", "v1 不提供向量接口，已预留", 404)

    return app


app = create_app()
