"""Open-Food-Facts-Client: Parsing und Fehlerbehandlung (ohne echtes Netz)."""

import httpx
import pytest

from app.services.off_client import OpenFoodFactsClient, parse_product

from .conftest import NUTELLA, UNKNOWN, FakeOff


@pytest.fixture
def off_and_fake():
    fake = FakeOff()
    client = OpenFoodFactsClient("https://off.test", "Test/1.0", transport=httpx.MockTransport(fake.handler))
    yield client, fake
    client.close()


def test_found_parses_german_name_and_first_brand(off_and_fake):
    off, _ = off_and_fake
    res = off.fetch(NUTELLA)
    assert res.status == "found"
    assert res.product.name == "Nutella"
    assert res.product.brand == "Ferrero"
    assert res.product.package_size == "400 g"
    assert res.product.image_url.startswith("https://")


def test_not_found_404(off_and_fake):
    off, _ = off_and_fake
    assert off.fetch(UNKNOWN).status == "not_found"


@pytest.mark.parametrize("mode", ["timeout", "connect_error", "server_error", "rate_limited", "garbage"])
def test_failures_never_raise(off_and_fake, mode):
    off, fake = off_and_fake
    fake.mode = mode
    res = off.fetch(NUTELLA)
    assert res.status == "error"
    assert res.error


def test_sends_user_agent_and_fields():
    seen = {}

    def handler(request: httpx.Request):
        seen["ua"] = request.headers.get("user-agent")
        seen["fields"] = request.url.params.get("fields")
        return httpx.Response(404, json={"status": "failure", "result": {"id": "product_not_found"}})

    off = OpenFoodFactsClient("https://off.test", "Lebensmittelverwaltung/0.1", transport=httpx.MockTransport(handler))
    off.fetch(NUTELLA)
    assert seen["ua"] == "Lebensmittelverwaltung/0.1"
    assert "product_name" in seen["fields"]


def test_parse_product_handles_missing_and_http_images():
    p = parse_product("1", {"product_name": "  ", "image_url": "http://img/x.jpg", "brands": None})
    assert p.name is None
    assert p.brand is None
    assert p.image_url == "https://img/x.jpg"
