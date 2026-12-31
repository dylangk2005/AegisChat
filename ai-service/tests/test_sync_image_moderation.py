"""Unit tests for synchronous image moderation endpoint (used for user avatar safety checks)."""

from __future__ import annotations

import io
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from PIL import Image

import main as ai_main
from core.config import get_settings
from vision.mock_classifier import MockClassifier


def _make_png(rgb: tuple[int, int, int], size: tuple[int, int] = (64, 64)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, rgb).save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture
def sync_client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    settings = get_settings()
    fake_container = SimpleNamespace(
        settings=settings,
        classifier=MockClassifier(),
        registry_loader=SimpleNamespace(active_version="v1.0.0"),
    )
    monkeypatch.setattr(ai_main, "_container", fake_container)
    return TestClient(ai_main.app)


def test_sync_moderate_requires_internal_api_key(sync_client: TestClient) -> None:
    png = _make_png((80, 140, 220))
    resp_missing = sync_client.post("/internal/v1/moderate/image", content=png)
    assert resp_missing.status_code == 403

    resp_bad = sync_client.post(
        "/internal/v1/moderate/image",
        content=png,
        headers={"X-Internal-Api-Key": "wrong-key"},
    )
    assert resp_bad.status_code == 403


def test_sync_moderate_safe_image(sync_client: TestClient) -> None:
    key = get_settings().ai_internal_api_key
    png = _make_png((80, 140, 220))
    resp = sync_client.post(
        "/internal/v1/moderate/image",
        content=png,
        headers={"X-Internal-Api-Key": key, "Content-Type": "application/octet-stream"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["action"] == "SAFE"
    assert body["predictedClass"] == "Safe"
    assert body["modelVersion"] == "v1.0.0"


def test_sync_moderate_crimson_image_flagged(sync_client: TestClient) -> None:
    key = get_settings().ai_internal_api_key
    png = _make_png((220, 20, 20))
    resp = sync_client.post(
        "/internal/v1/moderate/image",
        content=png,
        headers={"X-Internal-Api-Key": key, "Content-Type": "application/octet-stream"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["action"] in ("BLURRED", "BLOCKED")
    assert body["predictedClass"] == "Blood_Gore"


def test_sync_moderate_rejects_invalid_bytes(sync_client: TestClient) -> None:
    key = get_settings().ai_internal_api_key
    resp = sync_client.post(
        "/internal/v1/moderate/image",
        content=b"not an image at all",
        headers={"X-Internal-Api-Key": key, "Content-Type": "application/octet-stream"},
    )
    assert resp.status_code == 400
