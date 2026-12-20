import asyncio

import pytest
from httpx import ASGITransport, AsyncClient, Response

from app.main import create_app


async def request_health(origin: str | None = None) -> Response:
    headers = {"Origin": origin} if origin else None
    transport = ASGITransport(app=create_app())
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        return await client.get("/api/health", headers=headers)


def test_health_reports_api_liveness():
    response = asyncio.run(request_health())

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert response.headers["cache-control"] == "no-store"


@pytest.mark.parametrize(
    ("origin", "allowed_origin"),
    [("http://127.0.0.1:5173", "http://127.0.0.1:5173"), ("https://example.com", None)],
)
def test_health_cors_allows_only_configured_origins(monkeypatch, origin, allowed_origin):
    monkeypatch.setenv("QUEUELESS_CORS_ORIGINS", "http://127.0.0.1:5173, http://localhost:5173")

    response = asyncio.run(request_health(origin))

    assert response.headers.get("access-control-allow-origin") == allowed_origin


def test_health_cors_can_be_disabled(monkeypatch):
    monkeypatch.setenv("QUEUELESS_CORS_ORIGINS", "")

    response = asyncio.run(request_health("http://127.0.0.1:5173"))

    assert "access-control-allow-origin" not in response.headers


@pytest.mark.parametrize(
    "value", ["*", "http://example.test", "https://example.test/path", "https://*.example.test"]
)
def test_cors_rejects_invalid_origin_configuration(monkeypatch, value):
    monkeypatch.setenv("QUEUELESS_CORS_ORIGINS", value)
    with pytest.raises(ValueError, match="exact HTTPS"):
        create_app()


def test_public_abuse_limits_and_oversized_request():
    async def run():
        transport = ASGITransport(app=create_app())
        async with AsyncClient(transport=transport, base_url="http://testserver") as client:
            # A route miss avoids hitting the database while exercising the request limits.
            for _ in range(180):
                await client.get("/api/v1/public/unknown")
            response = await client.get("/api/v1/public/unknown")
            assert response.status_code == 429
            assert int(response.headers["retry-after"]) > 0
            response = await client.post("/api/v1/public/unknown", content=b"x" * 16385)
            assert response.status_code == 413

    asyncio.run(run())
