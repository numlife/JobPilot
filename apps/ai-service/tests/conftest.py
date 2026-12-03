"""测试夹具：真实 app + 可替换 Provider。"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import create_app
from app.providers.fake import FakeProvider
from app.providers.registry import get_provider


@pytest.fixture(autouse=True)
def _reset_caches():
    get_settings.cache_clear()
    get_provider.cache_clear()
    yield
    get_settings.cache_clear()
    get_provider.cache_clear()


@pytest.fixture
def client_factory() -> Callable[[Any], TestClient]:
    def _factory(provider: Any | None = None) -> TestClient:
        app = create_app()
        app.dependency_overrides[get_provider] = lambda: provider or FakeProvider()
        return TestClient(app)

    return _factory


@pytest.fixture
def client(client_factory: Callable[[Any], TestClient]) -> TestClient:
    return client_factory()
