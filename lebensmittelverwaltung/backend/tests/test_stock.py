"""Ein-/Ausbuchen, MHD-Reihenfolge, Lagerorte, Sync-Revision, Persistenz."""

from datetime import date, timedelta


def book(client, product_id, location_id, qty, mhd=None):
    payload = {"product_id": product_id, "location_id": location_id, "quantity": qty}
    if mhd:
        payload["best_before"] = mhd.isoformat()
    r = client.post("/api/stock", json=payload)
    assert r.status_code == 201, r.text
    return r.json()


def test_four_default_locations(client):
    locs = client.get("/api/locations").json()
    assert [l["name"] for l in locs] == ["Kühlschrank", "Gefrierschrank", "Vorratsschrank", "Getränkekühlschrank"]


def test_book_in_and_show_stock(client, locations, product_id):
    mhd = date.today() + timedelta(days=5)
    batch = book(client, product_id, locations["kuehlschrank"], 2, mhd)
    assert batch["quantity"] == 2
    assert batch["best_before"] == mhd.isoformat()
    assert batch["created_at"]

    stock = client.get(f"/api/locations/{locations['kuehlschrank']}/stock").json()
    assert len(stock) == 1
    assert stock[0]["total_quantity"] == 2
    assert stock[0]["next_best_before"] == mhd.isoformat()
    # anderer Lagerort bleibt leer
    assert client.get(f"/api/locations/{locations['gefrierschrank']}/stock").json() == []


def test_same_day_same_mhd_merges_into_one_batch(client, locations, product_id):
    mhd = date.today() + timedelta(days=5)
    a = book(client, product_id, locations["kuehlschrank"], 1, mhd)
    b = book(client, product_id, locations["kuehlschrank"], 1, mhd)
    c = book(client, product_id, locations["kuehlschrank"], 1, mhd + timedelta(days=1))
    assert a["id"] == b["id"]
    assert b["quantity"] == 2
    assert c["id"] != a["id"]


def test_product_can_have_batches_in_multiple_locations(client, locations, product_id):
    book(client, product_id, locations["kuehlschrank"], 1)
    book(client, product_id, locations["gefrierschrank"], 3)
    p = client.get(f"/api/products/{product_id}").json()
    assert p["total_quantity"] == 4
    assert {b["location_id"] for b in p["batches"]} == {locations["kuehlschrank"], locations["gefrierschrank"]}


def test_consume_batch_partial_and_full(client, locations, product_id):
    batch = book(client, product_id, locations["vorratsschrank"], 1.5)
    r = client.post(f"/api/stock/{batch['id']}/consume", json={"quantity": 0.5})
    assert r.status_code == 200
    assert r.json()["quantity"] == 1.0
    r = client.post(f"/api/stock/{batch['id']}/consume", json={"quantity": 1})
    assert r.status_code == 200
    assert r.json() is None
    assert client.get(f"/api/locations/{locations['vorratsschrank']}/stock").json() == []


def test_consume_more_than_available_is_rejected(client, locations, product_id):
    batch = book(client, product_id, locations["vorratsschrank"], 1)
    r = client.post(f"/api/stock/{batch['id']}/consume", json={"quantity": 2})
    assert r.status_code == 409
    assert "Nicht genug" in r.json()["detail"]


def test_consume_fifo_oldest_mhd_first(client, locations, product_id):
    today = date.today()
    late = book(client, product_id, locations["kuehlschrank"], 2, today + timedelta(days=10))
    early = book(client, product_id, locations["kuehlschrank"], 1, today + timedelta(days=2))
    no_mhd = book(client, product_id, locations["kuehlschrank"], 5)

    r = client.post(f"/api/products/{product_id}/consume", json={"quantity": 2, "location_id": locations["kuehlschrank"]})
    assert r.status_code == 200
    body = r.json()
    assert body["remaining_total"] == 6
    remaining = {b["id"]: b["quantity"] for b in body["batches"]}
    assert early["id"] not in remaining  # frühestes MHD komplett weg
    assert remaining[late["id"]] == 1  # dann vom nächsten
    assert remaining[no_mhd["id"]] == 5  # ohne MHD zuletzt


def test_consume_fifo_respects_location(client, locations, product_id):
    book(client, product_id, locations["kuehlschrank"], 1)
    book(client, product_id, locations["gefrierschrank"], 1)
    r = client.post(f"/api/products/{product_id}/consume", json={"quantity": 2, "location_id": locations["kuehlschrank"]})
    assert r.status_code == 409


def test_delete_batch(client, locations, product_id):
    batch = book(client, product_id, locations["kuehlschrank"], 3)
    assert client.delete(f"/api/stock/{batch['id']}").status_code == 204
    assert client.delete(f"/api/stock/{batch['id']}").status_code == 404


def test_book_in_validation(client, locations, product_id):
    assert client.post("/api/stock", json={"product_id": product_id, "location_id": locations["kuehlschrank"], "quantity": 0}).status_code == 422
    assert client.post("/api/stock", json={"product_id": product_id, "location_id": 999, "quantity": 1}).status_code == 404
    assert client.post("/api/stock", json={"product_id": 999, "location_id": locations["kuehlschrank"], "quantity": 1}).status_code == 404


def test_location_summary_counts_expiry(client, locations, product_id):
    today = date.today()
    book(client, product_id, locations["kuehlschrank"], 1, today - timedelta(days=1))
    book(client, product_id, locations["kuehlschrank"], 1, today + timedelta(days=2))
    book(client, product_id, locations["kuehlschrank"], 1, today + timedelta(days=30))
    k = next(l for l in client.get("/api/locations").json() if l["key"] == "kuehlschrank")
    assert k["product_count"] == 1
    assert k["batch_count"] == 3
    assert k["expired"] == 1
    assert k["expiring_soon"] == 1


def test_revision_increases_on_every_change(client, locations, product_id):
    r0 = client.get("/api/revision").json()["revision"]
    batch = book(client, product_id, locations["kuehlschrank"], 2)
    r1 = client.get("/api/revision").json()["revision"]
    client.post(f"/api/stock/{batch['id']}/consume", json={"quantity": 1})
    r2 = client.get("/api/revision").json()["revision"]
    assert r0 < r1 < r2


def test_data_persists_after_restart(make_client, settings):
    with make_client() as c1:
        loc = c1.get("/api/locations").json()[0]["id"]
        pid = c1.post("/api/products", json={"name": "Butter"}).json()["id"]
        c1.post("/api/stock", json={"product_id": pid, "location_id": loc, "quantity": 1})
    assert settings.database_path.is_file()
    with make_client() as c2:  # neue App-Instanz, gleiche Datei
        stock = c2.get(f"/api/locations/{loc}/stock").json()
        assert stock[0]["name"] == "Butter"
        assert len(c2.get("/api/locations").json()) == 4  # keine doppelten Lagerorte


def test_health(client):
    assert client.get("/api/health").json()["status"] == "ok"


def test_info_and_certificate(make_client, settings, tmp_path):
    with make_client() as c:
        assert c.get("/api/info").json()["certificate_available"] is False
        assert c.get("/api/zertifikat").status_code == 404
    cert = tmp_path / "ca.crt"
    cert.write_text("-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----\n")
    settings.ca_cert_file = cert
    settings.https_port = 8443
    with make_client() as c:
        info = c.get("/api/info").json()
        assert info == {"version": info["version"], "https_port": 8443, "certificate_available": True}
        r = c.get("/api/zertifikat")
        assert r.status_code == 200
        assert r.headers["content-type"].startswith("application/x-x509-ca-cert")
