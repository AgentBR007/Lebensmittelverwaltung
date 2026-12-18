"""Produktsuche, Cache, Ausfallverhalten und Dubletten-Schutz."""

from datetime import timedelta

from app.models import OffCacheEntry

from .conftest import NUTELLA, OTHER, UNKNOWN


def test_lookup_found_via_off(client, fake_off):
    r = client.get(f"/api/products/lookup/{NUTELLA}")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "found"
    assert body["suggestion"]["name"] == "Nutella"
    assert body["from_cache"] is False
    assert fake_off.calls == [NUTELLA]


def test_lookup_uses_cache_second_time(client, fake_off):
    client.get(f"/api/products/lookup/{NUTELLA}")
    r = client.get(f"/api/products/lookup/{NUTELLA}")
    assert r.json()["status"] == "found"
    assert r.json()["from_cache"] is True
    assert fake_off.calls == [NUTELLA]  # nur ein externer Aufruf


def test_lookup_not_found_is_cached(client, fake_off):
    assert client.get(f"/api/products/lookup/{UNKNOWN}").json()["status"] == "not_found"
    assert client.get(f"/api/products/lookup/{UNKNOWN}").json()["status"] == "not_found"
    assert fake_off.calls == [UNKNOWN]


def test_lookup_invalid_barcode(client, fake_off):
    r = client.get("/api/products/lookup/1234567890123")
    assert r.json()["status"] == "invalid"
    assert fake_off.calls == []


def test_lookup_api_down_returns_unavailable(client, fake_off):
    fake_off.mode = "timeout"
    r = client.get(f"/api/products/lookup/{NUTELLA}")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "unavailable"
    assert "manuell" in body["message"]


def test_lookup_api_down_uses_stale_cache(client, fake_off):
    client.get(f"/api/products/lookup/{NUTELLA}")
    # Cache künstlich altern lassen
    with client.app.state.session_factory() as s:
        entry = s.get(OffCacheEntry, NUTELLA)
        entry.fetched_at -= timedelta(days=365)
        s.commit()
    fake_off.mode = "server_error"
    body = client.get(f"/api/products/lookup/{NUTELLA}").json()
    assert body["status"] == "found"
    assert body["from_cache"] is True
    assert body["suggestion"]["name"] == "Nutella"
    assert body["message"]


def test_lookup_prefers_local_product(client, fake_off):
    client.post("/api/products", json={"name": "Meine Nutella", "barcode": NUTELLA, "source": "off"})
    body = client.get(f"/api/products/lookup/{NUTELLA}").json()
    assert body["status"] == "local"
    assert body["product"]["name"] == "Meine Nutella"
    assert fake_off.calls == []


def test_create_product_no_duplicates(client):
    r1 = client.post("/api/products", json={"name": "Wasser", "barcode": OTHER})
    r2 = client.post("/api/products", json={"name": "Anderer Name", "barcode": OTHER})
    assert r1.status_code == 201
    assert r2.status_code == 200
    assert r1.json()["id"] == r2.json()["id"]
    assert r2.json()["name"] == "Wasser"


def test_create_product_without_barcode_allowed_multiple(client):
    a = client.post("/api/products", json={"name": "Eier vom Hof"})
    b = client.post("/api/products", json={"name": "Brot vom Bäcker"})
    assert a.status_code == b.status_code == 201
    assert a.json()["barcode"] is None
    assert a.json()["id"] != b.json()["id"]


def test_create_product_validation(client):
    assert client.post("/api/products", json={"name": "   "}).status_code == 422
    r = client.post("/api/products", json={"name": "X", "barcode": "3017624010702"})
    assert r.status_code == 422
    assert "Barcode" in r.json()["detail"]
    assert client.post("/api/products", json={"name": "X", "image_url": "http://x"}).status_code == 422


def test_update_product(client, product_id):
    r = client.patch(f"/api/products/{product_id}", json={"name": "Vollmilch", "unit": "l"})
    assert r.status_code == 200
    assert r.json()["name"] == "Vollmilch"
    assert r.json()["unit"] == "l"


def test_product_not_found(client):
    assert client.get("/api/products/9999").status_code == 404
