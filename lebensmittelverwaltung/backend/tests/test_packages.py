"""Flaschen-/Packungsinhalt."""

import sqlite3

from app.packages import parse_package_amount


def test_parse_package_amount():
    assert parse_package_amount("700 ml", "ml") == 700
    assert parse_package_amount("0,7 l", "ml") == 700
    assert parse_package_amount("70 cl", "ml") == 700
    assert parse_package_amount("0,7l", "l") == 0.7
    assert parse_package_amount("1 kg", "g") == 1000
    assert parse_package_amount("500 g", "ml") is None
    assert parse_package_amount("6 x 0,33 l", "ml") is None
    assert parse_package_amount("700 ml", "Stk") is None
    assert parse_package_amount(None, "ml") is None


def test_create_fills_amount_from_package_size(client):
    r = client.post("/api/products", json={"name": "Gin", "unit": "ml", "package_size": "0,7 l"})
    assert r.json()["package_amount"] == 700
    r = client.post("/api/products", json={"name": "Rum", "unit": "ml", "package_amount": 1000})
    assert r.json()["package_amount"] == 1000
    r = client.post("/api/products", json={"name": "Eier", "unit": "Stk", "package_amount": 10})
    assert r.json()["package_amount"] is None


def test_edit_and_remove_amount(client):
    pid = client.post("/api/products", json={"name": "Wodka", "unit": "ml"}).json()["id"]
    assert client.patch(f"/api/products/{pid}", json={"package_amount": 700}).json()["package_amount"] == 700
    assert client.patch(f"/api/products/{pid}", json={"package_amount": 0}).json()["package_amount"] is None
    client.patch(f"/api/products/{pid}", json={"package_amount": 700})
    assert client.patch(f"/api/products/{pid}", json={"unit": "Stk"}).json()["package_amount"] is None


def test_migration_keeps_ml_stock_and_fills_amount(make_client, settings):
    """Alte Datenbank ohne Spalte: Bestand in ml bleibt, Flaschengröße wird aus der Packungsgröße übernommen."""
    with make_client() as c:
        pid = c.post("/api/products", json={"name": "Gin", "unit": "ml", "package_size": "700 ml"}).json()["id"]
        loc = c.get("/api/locations").json()[0]["id"]
        c.post("/api/stock", json={"product_id": pid, "location_id": loc, "quantity": 1360})
    con = sqlite3.connect(settings.database_path)
    con.execute("ALTER TABLE products DROP COLUMN package_amount")
    con.execute("DELETE FROM meta WHERE key = 'package_amounts_filled'")
    con.commit()
    con.close()
    with make_client() as c:
        p = c.get(f"/api/products/{pid}").json()
        assert p["package_amount"] == 700
        assert p["total_quantity"] == 1360
