"""Test-Hilfen: frische SQLite-Datei pro Test und ein gefälschtes Open Food Facts."""

from __future__ import annotations

import json
from collections.abc import Callable

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.services.off_client import OpenFoodFactsClient

# Gültige EAN-13 (Prüfziffer korrekt)
NUTELLA = "3017624010701"
UNKNOWN = "4006381333931"
OTHER = "4000417025005"


class FakeOff:
    """Steuerbares Open Food Facts. ``mode`` bestimmt die Antwort."""

    def __init__(self) -> None:
        self.mode = "found"
        self.calls: list[str] = []
        self.products: dict[str, dict] = {
            NUTELLA: {
                "code": NUTELLA,
                "product_name_de": "Nutella",
                "product_name": "Nutella Hazelnut",
                "brands": "Ferrero, Nutella",
                "quantity": "400 g",
                "image_front_url": "https://images.openfoodfacts.org/nutella.jpg",
            },
            OTHER: {"code": OTHER, "product_name": "Mineralwasser", "brands": "Quelle"},
        }

    def handler(self, request: httpx.Request) -> httpx.Response:
        barcode = request.url.path.rstrip("/").split("/")[-1]
        self.calls.append(barcode)
        if self.mode == "timeout":
            raise httpx.ReadTimeout("timeout", request=request)
        if self.mode == "connect_error":
            raise httpx.ConnectError("no route", request=request)
        if self.mode == "server_error":
            return httpx.Response(503, text="Service Unavailable")
        if self.mode == "rate_limited":
            return httpx.Response(429, json={"status": "failure"})
        if self.mode == "garbage":
            return httpx.Response(200, text="<html>kein json</html>")
        product = self.products.get(barcode)
        if product is None:
            return httpx.Response(
                404,
                json={
                    "code": barcode,
                    "status": "failure",
                    "result": {"id": "product_not_found", "name": "Product not found"},
                    "errors": [],
                },
            )
        return httpx.Response(
            200,
            content=json.dumps(
                {
                    "code": barcode,
                    "status": "success",
                    "result": {"id": "product_found"},
                    "product": product,
                }
            ),
            headers={"content-type": "application/json"},
        )


@pytest.fixture
def fake_off() -> FakeOff:
    return FakeOff()


@pytest.fixture
def settings(tmp_path) -> Settings:
    return Settings(data_dir=tmp_path / "data", frontend_dist=None)


@pytest.fixture
def make_client(settings, fake_off) -> Callable[[], TestClient]:
    def _make() -> TestClient:
        off = OpenFoodFactsClient(
            base_url="https://off.test",
            user_agent="Test/1.0",
            transport=httpx.MockTransport(fake_off.handler),
        )
        return TestClient(create_app(settings=settings, off_client=off))

    return _make


@pytest.fixture
def client(make_client):
    with make_client() as c:
        yield c


@pytest.fixture
def locations(client) -> dict[str, int]:
    return {loc["key"]: loc["id"] for loc in client.get("/api/locations").json()}


@pytest.fixture
def product_id(client) -> int:
    r = client.post("/api/products", json={"name": "Milch", "barcode": UNKNOWN, "unit": "Stk"})
    assert r.status_code == 201
    return r.json()["id"]
