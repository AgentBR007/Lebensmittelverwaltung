"""Lagerorte anlegen, ändern, sortieren, löschen; Migration alter Datenbanken."""

import sqlite3

from .conftest import UNKNOWN


def names(client):
    return [l["name"] for l in client.get("/api/locations").json()]


def test_defaults_have_colors(client):
    locs = client.get("/api/locations").json()
    assert [(l["name"], l["color"]) for l in locs] == [
        ("Kühlschrank", "petrol"),
        ("Gefrierschrank", "blau"),
        ("Vorratsschrank", "ocker"),
        ("Getränkekühlschrank", "gruen"),
    ]


def test_create_appends_and_is_usable(client):
    r = client.post("/api/locations", json={"name": "  Bar  ", "icon": "bar", "color": "beere"})
    assert r.status_code == 201, r.text
    bar = r.json()
    assert bar["name"] == "Bar" and bar["icon"] == "bar" and bar["color"] == "beere"
    assert names(client)[-1] == "Bar"
    pid = client.post("/api/products", json={"name": "Gin"}).json()["id"]
    assert client.post("/api/stock", json={"product_id": pid, "location_id": bar["id"], "quantity": 1}).status_code == 201
    assert client.get(f"/api/locations/{bar['id']}/stock").json()[0]["name"] == "Gin"


def test_create_validation(client):
    assert client.post("/api/locations", json={"name": "   "}).status_code == 422
    assert client.post("/api/locations", json={"name": "X", "icon": "rakete"}).status_code == 422
    assert client.post("/api/locations", json={"name": "X", "color": "pink"}).status_code == 422
    assert client.post("/api/locations", json={"name": "kühlschrank"}).status_code == 409


def test_rename_and_restyle(client, locations):
    fridge = locations["kuehlschrank"]
    r = client.patch(f"/api/locations/{fridge}", json={"name": "Küche Kühlschrank", "color": "violett"})
    assert r.status_code == 200
    assert r.json()["name"] == "Küche Kühlschrank" and r.json()["icon"] == "fridge"
    assert client.patch(f"/api/locations/{fridge}", json={"name": "Gefrierschrank"}).status_code == 409
    assert client.patch(f"/api/locations/{UNKNOWN}", json={"name": "Y"}).status_code == 404


def test_delete_only_when_empty(client, locations):
    pantry = locations["vorratsschrank"]
    pid = client.post("/api/products", json={"name": "Reis"}).json()["id"]
    client.post("/api/stock", json={"product_id": pid, "location_id": pantry, "quantity": 1})
    r = client.delete(f"/api/locations/{pantry}")
    assert r.status_code == 409
    assert "Vorratsschrank" in r.json()["detail"] and "umlagern" in r.json()["detail"]
    client.post(f"/api/products/{pid}/consume", json={"quantity": 1})
    assert client.delete(f"/api/locations/{pantry}").status_code == 204
    assert "Vorratsschrank" not in names(client)
    # Produkt selbst bleibt erhalten
    assert client.get(f"/api/products/{pid}").status_code == 200


def test_last_location_cannot_be_deleted(client):
    ids = [l["id"] for l in client.get("/api/locations").json()]
    for i in ids[:-1]:
        assert client.delete(f"/api/locations/{i}").status_code == 204
    assert client.delete(f"/api/locations/{ids[-1]}").status_code == 409


def test_reorder(client):
    ids = [l["id"] for l in client.get("/api/locations").json()]
    new = list(reversed(ids))
    assert client.put("/api/locations/order", json={"ids": new}).status_code == 204
    assert [l["id"] for l in client.get("/api/locations").json()] == new
    assert client.put("/api/locations/order", json={"ids": new[:2]}).status_code == 409


def test_deleted_default_stays_deleted_after_restart(make_client):
    with make_client() as c1:
        freezer = next(l["id"] for l in c1.get("/api/locations").json() if l["name"] == "Gefrierschrank")
        assert c1.delete(f"/api/locations/{freezer}").status_code == 204
        c1.post("/api/locations", json={"name": "Bar"})
    with make_client() as c2:
        assert names(c2) == ["Kühlschrank", "Vorratsschrank", "Getränkekühlschrank", "Bar"]


def test_old_database_gets_colors(make_client, settings):
    # Datenbank wie in Version 0.4: ohne Spalte color, ohne Merker locations_seeded
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(settings.database_path)
    con.executescript(
        """
        CREATE TABLE storage_locations (id INTEGER PRIMARY KEY, key VARCHAR(50) UNIQUE NOT NULL,
            name VARCHAR(100) NOT NULL, icon VARCHAR(50) NOT NULL, sort_order INTEGER NOT NULL);
        INSERT INTO storage_locations VALUES (1,'kuehlschrank','Kühlschrank','fridge',1),
            (3,'vorratsschrank','Vorratsschrank','pantry',3);
        """
    )
    con.commit()
    con.close()
    with make_client() as c:
        locs = c.get("/api/locations").json()
        # vorhandene Orte bleiben, fehlende Standardorte werden NICHT ergänzt
        assert [(l["name"], l["color"]) for l in locs] == [("Kühlschrank", "petrol"), ("Vorratsschrank", "ocker")]
