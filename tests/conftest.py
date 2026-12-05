"""Shared fixtures. Tests must never depend on the repo-root .env."""
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


@pytest.fixture(scope="session")
def settings() -> Settings:
    return Settings(
        _env_file=None,
        app_env="testing",
        health_check_db=False,
        log_dir=None,
        log_json=True,
        log_level="INFO",
    )


@pytest.fixture
def client(settings, monkeypatch):
    # Route handlers use the settings accessor directly; pin it to this test
    # fixture so a developer's repo-root .env cannot change API expectations.
    from app.api.v1 import catalog

    monkeypatch.setattr(catalog, "get_settings", lambda: settings)
    app = create_app(settings)
    with TestClient(app) as test_client:
        yield test_client
