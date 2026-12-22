"""Mindestbestand, Migration und Home-Assistant-Sensoren."""

import json
import sqlite3
import time
from datetime import date, timedelta

import httpx

from app.config import Settings
from app.db import SCHEMA_VERSION, init_db, make_engine, make_session_factory
from app.main import create_app
from app.services.ha_sensors import (
    ENTITY_EXPIRED,
    ENTITY_EXPIRING,
    ENTITY_MIN_STOCK,
    HomeAssistantPublisher,
    compute_sensors,
)


def book(client, pid, loc, qty, mhd=None):
    data = {"product_id": pid, "location_id": loc, "quantity": qty}
    if mhd:
        data["best_before"] = mhd.isoformat()
    r = client.post("/api/stock", json=data)
    assert r.status_code == 201, r.text
    return r.json()


def test_set_and_clear_min_stock(client, product_id):
    r = client.patch(f"/api/products/{product_id}", json={"min_stock": 2})
    assert r.json()["min_stock"] == 2
    assert r.json()["below_min_stock"] is True  # Bestand 0 < 2
    r = client.patch(f"/api/products/{product_id}", json={"min_stock": 0})
    assert r.json()["min_stock"] is None
    assert r.json()["below_min_stock"] is False
    assert client.patch(f"/api/products/{product_id}", json={"min_stock": -1}).status_code == 422


def test_patch_unit_null_is_ignored(client, product_id):
    r = client.patch(f"/api/products/{product_id}", json={"unit": None})
    assert r.status_code == 200
    assert r.json()["unit"] == "Stk"


def test_min_stock_counts_all_locations(client, locations, product_id):
    client.patch(f"/api/products/{product_id}", json={"min_stock": 3})
    book(client, product_id, locations["kuehlschrank"], 1)
    book(client, product_id, locations["vorratsschrank"], 2)
    assert client.get(f"/api/products/{product_id}").json()["below_min_stock"] is False
    sensors = client.get("/api/ha/sensors").json()
    assert sensors[ENTITY_MIN_STOCK]["state"] == "0"

    client.post(f"/api/products/{product_id}/consume", json={"quantity": 1})
    s = client.get("/api/ha/sensors").json()[ENTITY_MIN_STOCK]
    assert s["state"] == "1"
    item = s["attributes"]["produkte"][0]
    assert item["name"] == "Milch"
    assert item["bestand"] == 2
    assert item["mindestbestand"] == 3
    assert item["fehlmenge"] == 1
    assert item["einheit"] == "Stk"
    assert s["attributes"]["namen"] == ["Milch"]


def test_product_without_stock_still_listed(client):
    pid = client.post("/api/products", json={"name": "Butter", "min_stock": 1}).json()["id"]
    s = client.get("/api/ha/sensors").json()[ENTITY_MIN_STOCK]
    assert [p["id"] for p in s["attributes"]["produkte"]] == [pid]


def test_expiry_sensors(client, locations, product_id):
    today = date.today()
    other = client.post("/api/products", json={"name": "Joghurt"}).json()["id"]
    book(client, product_id, locations["kuehlschrank"], 1, today - timedelta(days=2))
    book(client, product_id, locations["gefrierschrank"], 1, today - timedelta(days=1))
    book(client, other, locations["kuehlschrank"], 4, today + timedelta(days=3))
    book(client, other, locations["kuehlschrank"], 1, today + timedelta(days=20))

    sensors = client.get("/api/ha/sensors").json()
    expired = sensors[ENTITY_EXPIRED]
    assert expired["state"] == "1"
    milk = expired["attributes"]["produkte"][0]
    assert milk["menge"] == 2  # beide abgelaufenen Chargen zusammen
    assert milk["tage"] == -2
    assert milk["lagerorte"] == ["Gefrierschrank", "Kühlschrank"]

    soon = sensors[ENTITY_EXPIRING]
    assert soon["state"] == "1"
    jog = soon["attributes"]["produkte"][0]
    assert jog["name"] == "Joghurt"
    assert jog["menge"] == 4  # Charge in 20 Tagen zählt nicht
    assert jog["mhd_text"] == (today + timedelta(days=3)).strftime("%d.%m.%Y")


def test_warning_days_setting(tmp_path):
    engine = make_engine(f"sqlite:///{tmp_path / 'x.db'}")
    init_db(engine)
    factory = make_session_factory(engine)
    with factory() as s:
        from app.models import Product, StockBatch

        p = Product(name="Käse")
        s.add(p)
        s.flush()
        s.add(StockBatch(product_id=p.id, location_id=1, quantity=1, best_before=date.today() + timedelta(days=5)))
        s.commit()
        assert compute_sensors(s, warning_days=3)[ENTITY_EXPIRING]["state"] == "0"
        assert compute_sensors(s, warning_days=7)[ENTITY_EXPIRING]["state"] == "1"


def test_migration_adds_min_stock_to_old_database(tmp_path):
    db = tmp_path / "alt.db"
    con = sqlite3.connect(db)
    con.executescript(
        """
        CREATE TABLE products (id INTEGER PRIMARY KEY, barcode VARCHAR(14) UNIQUE, name VARCHAR(200) NOT NULL,
          brand VARCHAR(200), image_url VARCHAR(500), package_size VARCHAR(100), unit VARCHAR(10) NOT NULL,
          source VARCHAR(20) NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL);
        INSERT INTO products VALUES (1, NULL, 'Altes Produkt', NULL, NULL, NULL, 'Stk', 'manual',
          '2026-12-01 10:00:00', '2026-12-01 10:00:00');
        """
    )
    con.commit()
    con.close()
    engine = make_engine(f"sqlite:///{db}")
    init_db(engine)
    init_db(engine)  # zweimal: darf nicht fehlschlagen
    with make_session_factory(engine)() as s:
        from app.models import Meta, Product

        p = s.get(Product, 1)
        assert p.name == "Altes Produkt"
        assert p.min_stock is None
        assert s.get(Meta, "schema_version").value == str(SCHEMA_VERSION)


class FakeHA:
    def __init__(self):
        self.posts: list[tuple[str, dict, str]] = []
        self.fail = False

    def handler(self, request: httpx.Request) -> httpx.Response:
        if self.fail:
            raise httpx.ConnectError("down", request=request)
        self.posts.append((request.url.path, json.loads(request.content), request.headers["authorization"]))
        return httpx.Response(201, json={})


def test_publisher_posts_all_sensors(tmp_path):
    engine = make_engine(f"sqlite:///{tmp_path / 'p.db'}")
    init_db(engine)
    fake = FakeHA()
    pub = HomeAssistantPublisher(
        make_session_factory(engine), "http://supervisor/core/api", "geheim", transport=httpx.MockTransport(fake.handler)
    )
    assert pub.publish_once() is True
    paths = sorted(p for p, _, _ in fake.posts)
    assert paths == sorted(f"/core/api/states/{e}" for e in (ENTITY_MIN_STOCK, ENTITY_EXPIRING, ENTITY_EXPIRED))
    assert all(auth == "Bearer geheim" for _, _, auth in fake.posts)
    assert fake.posts[0][1]["attributes"]["unit_of_measurement"] == "Produkte"

    # Unverändert und nicht erzwungen → keine neuen Meldungen
    fake.posts.clear()
    assert pub.publish_once(force=False) is True
    assert fake.posts == []

    # Ausfall → kein Absturz
    fake.fail = True
    assert pub.publish_once() is False
    pub.stop()


def test_publisher_runs_in_app_and_reacts_to_changes(tmp_path, fake_off):
    from app.services.off_client import OpenFoodFactsClient

    fake = FakeHA()
    settings = Settings(data_dir=tmp_path / "d", ha_publish=True, ha_token="t", frontend_dist=None)
    off = OpenFoodFactsClient("https://off.test", "T", transport=httpx.MockTransport(fake_off.handler))
    app = create_app(settings=settings, off_client=off, ha_transport=httpx.MockTransport(fake.handler))
    from fastapi.testclient import TestClient

    HomeAssistantPublisher.CHECK_SECONDS = 0.1
    try:
        with TestClient(app) as c:
            deadline = time.time() + 3
            while len(fake.posts) < 3 and time.time() < deadline:
                time.sleep(0.05)
            assert len(fake.posts) >= 3  # Start-Meldung
            c.post("/api/products", json={"name": "Brot", "min_stock": 1})
            deadline = time.time() + 3
            while time.time() < deadline:
                states = {p: b for p, b, _ in fake.posts}
                if states.get(f"/core/api/states/{ENTITY_MIN_STOCK}", {}).get("state") == "1":
                    break
                time.sleep(0.05)
            assert states[f"/core/api/states/{ENTITY_MIN_STOCK}"]["state"] == "1"
            assert c.get("/api/info").json()["home_assistant"] is True
    finally:
        HomeAssistantPublisher.CHECK_SECONDS = 2.0


def test_publisher_disabled_without_token(client):
    assert client.app.state.ha_publisher is None
    assert client.get("/api/info").json()["home_assistant"] is False


class FakeSupervisor(FakeHA):
    """Kennt zusätzlich die Auskunft des Supervisors über das Add-on."""

    def handler(self, request: httpx.Request) -> httpx.Response:
        if request.url.path == "/addons/self/info":
            assert request.headers["authorization"] == "Bearer geheim"
            return httpx.Response(
                200,
                json={"result": "ok", "data": {"slug": "abc_vorrat", "ingress_entry": "/api/hassio_ingress/XYZ"}},
            )
        return super().handler(request)


def test_card_sensor_tells_path_and_revision(tmp_path):
    engine = make_engine(f"sqlite:///{tmp_path / 'k.db'}")
    init_db(engine)
    fake = FakeSupervisor()
    pub = HomeAssistantPublisher(
        make_session_factory(engine), "http://supervisor/core/api", "geheim", transport=httpx.MockTransport(fake.handler)
    )
    assert pub.publish_once() is True
    card = {p: b for p, b, _ in fake.posts}["/core/api/states/sensor.vorrat_karte"]
    assert card["state"] == "0"
    assert card["attributes"]["pfad"] == "/api/hassio_ingress/XYZ"
    assert card["attributes"]["slug"] == "abc_vorrat"
    assert card["attributes"]["warntage"] == 3
    pub.stop()


def test_card_files_are_served(client):
    for name in ("vorrat-karte.js", "vorrat-karte-inhalt.js"):
        r = client.get(f"/karte/{name}")
        assert r.status_code == 200
        assert r.headers["content-type"].startswith("text/javascript")
        assert r.headers["cache-control"] == "no-cache"
    assert client.get("/karte/main.py").status_code == 404
