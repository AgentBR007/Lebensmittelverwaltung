"""Umlagern zwischen Lagerorten."""

from .conftest import UNKNOWN


def mk(client, name="Milch"):
    return client.post("/api/products", json={"name": name, "unit": "l"}).json()["id"]


def book(client, pid, loc, qty, mhd=None):
    r = client.post("/api/stock", json={"product_id": pid, "location_id": loc, "quantity": qty, "best_before": mhd})
    assert r.status_code == 201, r.text


def move(client, pid, src, dst, qty, mhd=None):
    return client.post(
        "/api/stock/move",
        json={"product_id": pid, "from_location_id": src, "to_location_id": dst, "quantity": qty, "best_before": mhd},
    )


def by_location(product):
    out = {}
    for b in product["batches"]:
        out.setdefault(b["location_id"], []).append((b["quantity"], b["best_before"]))
    return out


def test_move_part_with_new_mhd(client, locations):
    pantry, fridge = locations["vorratsschrank"], locations["kuehlschrank"]
    pid = mk(client)
    book(client, pid, pantry, 3, "2027-06-01")
    r = move(client, pid, pantry, fridge, 1, "2026-12-30")
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["total_quantity"] == 3
    assert by_location(p) == {pantry: [(2.0, "2027-06-01")], fridge: [(1.0, "2026-12-30")]}


def test_move_all_removes_source_batch(client, locations):
    pantry, fridge = locations["vorratsschrank"], locations["kuehlschrank"]
    pid = mk(client)
    book(client, pid, pantry, 2, "2027-06-01")
    p = move(client, pid, pantry, fridge, 2, None).json()
    assert by_location(p) == {fridge: [(2.0, None)]}


def test_move_takes_oldest_mhd_first(client, locations):
    pantry, fridge = locations["vorratsschrank"], locations["kuehlschrank"]
    pid = mk(client)
    book(client, pid, pantry, 1, "2027-09-01")
    book(client, pid, pantry, 1, "2027-03-01")
    p = move(client, pid, pantry, fridge, 1, "2026-12-31").json()
    assert by_location(p)[pantry] == [(1.0, "2027-09-01")]


def test_move_merges_with_same_mhd_in_target(client, locations):
    pantry, fridge = locations["vorratsschrank"], locations["kuehlschrank"]
    pid = mk(client)
    book(client, pid, pantry, 2)
    book(client, pid, fridge, 1, "2026-12-30")
    p = move(client, pid, pantry, fridge, 1, "2026-12-30").json()
    assert by_location(p)[fridge] == [(2.0, "2026-12-30")]


def test_move_more_than_available_changes_nothing(client, locations):
    pantry, fridge = locations["vorratsschrank"], locations["kuehlschrank"]
    pid = mk(client)
    book(client, pid, pantry, 1)
    book(client, pid, fridge, 5)  # anderer Ort zählt nicht mit
    r = move(client, pid, pantry, fridge, 2)
    assert r.status_code == 409
    p = client.get(f"/api/products/{pid}").json()
    assert p["total_quantity"] == 6
    assert by_location(p)[pantry] == [(1.0, None)]


def test_move_validation_and_unknown_ids(client, locations):
    pantry = locations["vorratsschrank"]
    pid = mk(client)
    book(client, pid, pantry, 1)
    assert move(client, pid, pantry, pantry, 1).status_code == 422
    assert move(client, pid, pantry, locations["kuehlschrank"], 0).status_code == 422
    assert move(client, pid, pantry, UNKNOWN, 1).status_code == 404
    assert move(client, UNKNOWN, pantry, locations["kuehlschrank"], 1).status_code == 404


def test_move_bumps_revision(client, locations):
    pantry, fridge = locations["vorratsschrank"], locations["kuehlschrank"]
    pid = mk(client)
    book(client, pid, pantry, 1)
    before = client.get("/api/revision").json()["revision"]
    move(client, pid, pantry, fridge, 1)
    assert client.get("/api/revision").json()["revision"] > before


def test_move_keeps_each_bottles_own_mhd(client, locations):
    """Drei Flaschen mit drei MHDs bleiben nach dem Umlagern drei MHDs."""
    cellar, fridge = locations["vorratsschrank"], locations["kuehlschrank"]
    pid = mk(client, "Sekt")
    book(client, pid, cellar, 1, "2027-01-10")
    book(client, pid, cellar, 1, "2026-12-30")
    book(client, pid, cellar, 1, "2027-03-01")
    r = client.post(
        "/api/stock/move",
        json={"product_id": pid, "from_location_id": cellar, "to_location_id": fridge, "quantity": 3, "keep_best_before": True},
    )
    assert r.status_code == 200, r.text
    got = by_location(r.json())
    assert cellar not in got
    assert sorted(got[fridge]) == [(1.0, "2026-12-30"), (1.0, "2027-01-10"), (1.0, "2027-03-01")]


def test_move_part_keeping_mhd_takes_oldest_first(client, locations):
    cellar, fridge = locations["vorratsschrank"], locations["kuehlschrank"]
    pid = mk(client, "Sekt")
    book(client, pid, cellar, 2, "2027-03-01")
    book(client, pid, cellar, 1, "2026-12-30")
    r = client.post(
        "/api/stock/move",
        json={"product_id": pid, "from_location_id": cellar, "to_location_id": fridge, "quantity": 2, "keep_best_before": True},
    )
    got = by_location(r.json())
    assert sorted(got[fridge]) == [(1.0, "2026-12-30"), (1.0, "2027-03-01")]
    assert got[cellar] == [(1.0, "2027-03-01")]
