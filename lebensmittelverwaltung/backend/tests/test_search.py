"""Produktsuche und Filter."""

from .conftest import OTHER, UNKNOWN


def mk(client, name, **extra):
    r = client.post("/api/products", json={"name": name, **extra})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def book(client, pid, loc, qty):
    assert client.post("/api/stock", json={"product_id": pid, "location_id": loc, "quantity": qty}).status_code == 201


def names(client, **params):
    r = client.get("/api/products", params=params)
    assert r.status_code == 200
    return [p["name"] for p in r.json()]


def test_substring_case_and_umlaut_insensitive(client, locations):
    k = mk(client, "Bergkäse am Stück")
    book(client, k, locations["kuehlschrank"], 1)
    mk(client, "Butter")
    assert names(client, q="käse") == ["Bergkäse am Stück"]
    assert names(client, q="KASE") == ["Bergkäse am Stück"]
    assert names(client, q="erg") == ["Bergkäse am Stück"]
    assert names(client, q="xyz") == []


def test_all_words_must_match_in_any_order(client):
    mk(client, "Vollmilch 1,5 %", brand="Weihenstephan")
    mk(client, "Milchreis", brand="Müllermilch")
    assert names(client, q="milch weihen") == ["Vollmilch 1,5 %"]
    assert names(client, q="weihen milch") == ["Vollmilch 1,5 %"]
    assert sorted(names(client, q="milch")) == ["Milchreis", "Vollmilch 1,5 %"]


def test_search_by_brand_and_barcode(client):
    mk(client, "Wasser", brand="Quelle", barcode=OTHER)
    assert names(client, q="quelle") == ["Wasser"]
    assert names(client, q=OTHER[-6:]) == ["Wasser"]


def test_in_stock_filter_and_sorting(client, locations):
    a = mk(client, "Apfelsaft")
    z = mk(client, "Zucker")
    mk(client, "Ananas")  # kein Bestand
    book(client, z, locations["vorratsschrank"], 2)
    book(client, a, locations["getraenkekuehlschrank"], 1)
    assert names(client) == ["Apfelsaft", "Zucker", "Ananas"]  # Bestand zuerst
    assert names(client, in_stock="true") == ["Apfelsaft", "Zucker"]


def test_with_min_stock_includes_products_without_stock(client, locations):
    """Ein Produkt, das ausgebucht wurde, muss mit Mindestbestand auffindbar bleiben."""
    m = mk(client, "Milch", min_stock=2)
    mk(client, "Brot")
    book(client, m, locations["kuehlschrank"], 1)
    client.post(f"/api/products/{m}/consume", json={"quantity": 1})
    found = client.get("/api/products", params={"with_min_stock": "true"}).json()
    assert [p["name"] for p in found] == ["Milch"]
    assert found[0]["total_quantity"] == 0
    assert found[0]["below_min_stock"] is True
    # Mindestbestand entfernen → fällt aus der Liste
    assert client.patch(f"/api/products/{m}", json={"min_stock": 0}).status_code == 200
    assert names(client, with_min_stock="true") == []


def test_results_contain_batches(client, locations):
    p = mk(client, "Joghurt")
    book(client, p, locations["kuehlschrank"], 2)
    book(client, p, locations["gefrierschrank"], 1)
    r = client.get("/api/products", params={"q": "jog"}).json()[0]
    assert r["total_quantity"] == 3
    assert {b["location_id"] for b in r["batches"]} == {locations["kuehlschrank"], locations["gefrierschrank"]}


def test_search_route_does_not_shadow_others(client, product_id):
    assert client.get(f"/api/products/{product_id}").status_code == 200
    assert client.get(f"/api/products/lookup/{UNKNOWN}").status_code == 200
