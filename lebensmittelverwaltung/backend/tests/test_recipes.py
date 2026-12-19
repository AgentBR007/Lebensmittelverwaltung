"""Sorten, Rezepte und der Abgleich mit dem Bestand."""


def mk(client, name, sorte=None, **extra):
    r = client.post("/api/products", json={"name": name, **extra})
    pid = r.json()["id"]
    if sorte is not None:
        assert client.patch(f"/api/products/{pid}", json={"sorte": sorte}).status_code == 200
    return pid


def book(client, pid, loc, qty=1):
    assert client.post("/api/stock", json={"product_id": pid, "location_id": loc, "quantity": qty}).status_code == 201


def recipe(client, name):
    return next(r for r in client.get("/api/recipes").json() if r["name"] == name)


def test_standard_recipes_are_seeded_once(make_client):
    with make_client() as c1:
        recipes = c1.get("/api/recipes").json()
        assert len(recipes) >= 25
        assert all(r["source"] == "standard" for r in recipes)
        gt = next(r for r in recipes if r["name"] == "Gin Tonic")
        assert c1.delete(f"/api/recipes/{gt['id']}").status_code == 204
    with make_client() as c2:  # Neustart: gelöschtes Rezept kommt nicht wieder
        names = [r["name"] for r in c2.get("/api/recipes").json()]
        assert "Gin Tonic" not in names and "Mojito" in names


def test_product_sorte_set_cleaned_and_removed(client):
    pid = mk(client, "Bacardi Carta Blanca", sorte="  weißer   Rum ")
    assert client.get(f"/api/products/{pid}").json()["sorte"] == "weißer Rum"
    assert client.patch(f"/api/products/{pid}", json={"sorte": ""}).json()["sorte"] is None


def test_missing_ingredients_follow_stock(client, locations):
    bar = locations["getraenkekuehlschrank"]
    # Gin Tonic: Gin + Tonic Water; Eis ist immer da, Limette optional
    assert recipe(client, "Gin Tonic")["missing"] == ["Gin", "Tonic Water"]
    gin = mk(client, "Gordon's London Dry", sorte="gin")  # Groß-/Kleinschreibung egal
    book(client, gin, bar)
    assert recipe(client, "Gin Tonic")["missing"] == ["Tonic Water"]
    tonic = mk(client, "Thomas Henry Tonic", sorte="Tonic Water")
    book(client, tonic, bar, 4)
    gt = recipe(client, "Gin Tonic")
    assert gt["missing"] == []
    # Machbare Rezepte stehen vorne
    assert client.get("/api/recipes").json()[0]["missing"] == []
    # Ausgebucht → fehlt wieder
    client.post(f"/api/products/{gin}/consume", json={"quantity": 1})
    assert recipe(client, "Gin Tonic")["missing"] == ["Gin"]


def test_umlaut_folding_matches(client, locations):
    pid = mk(client, "Havana Club 3", sorte="Weisser Rum")
    book(client, pid, locations["vorratsschrank"])
    assert "Weißer Rum" not in recipe(client, "Daiquiri")["missing"]


def test_detail_lists_products_and_locations(client, locations):
    pid = mk(client, "Tanqueray", sorte="Gin")
    book(client, pid, locations["vorratsschrank"])
    gt = recipe(client, "Gin Tonic")
    d = client.get(f"/api/recipes/{gt['id']}").json()
    by = {i["sorte"]: i for i in d["ingredients"]}
    assert by["Gin"]["available"] and by["Gin"]["products"][0]["name"] == "Tanqueray"
    assert by["Gin"]["products"][0]["locations"] == ["Vorratsschrank"]
    assert by["Eiswürfel"]["always_available"] is True
    assert by["Limette"]["optional"] is True and by["Limette"]["available"] is False
    assert d["instructions"]


def test_create_update_delete_own_recipe(client):
    body = {
        "name": " Haus-Spritz ",
        "glass": "Weinglas",
        "instructions": "Alles ins Glas.",
        "ingredients": [
            {"sorte": "Prosecco", "amount": 10, "unit": "cl"},
            {"sorte": "Rhabarbersirup", "amount": 2, "unit": "cl"},
            {"sorte": "Minze", "optional": True},
        ],
    }
    r = client.post("/api/recipes", json=body)
    assert r.status_code == 201, r.text
    d = r.json()
    assert d["name"] == "Haus-Spritz" and d["source"] == "eigen"
    assert d["missing"] == ["Prosecco", "Rhabarbersirup"]
    assert [i["sorte"] for i in d["ingredients"]] == ["Prosecco", "Rhabarbersirup", "Minze"]

    body["ingredients"] = body["ingredients"][:1]
    d2 = client.put(f"/api/recipes/{d['id']}", json=body).json()
    assert [i["sorte"] for i in d2["ingredients"]] == ["Prosecco"]

    assert client.delete(f"/api/recipes/{d['id']}").status_code == 204
    assert client.get(f"/api/recipes/{d['id']}").status_code == 404


def test_recipe_validation(client):
    assert client.post("/api/recipes", json={"name": "X", "ingredients": []}).status_code == 422
    assert client.post("/api/recipes", json={"name": " ", "ingredients": [{"sorte": "Gin"}]}).status_code == 422
    assert client.post("/api/recipes", json={"name": "X", "ingredients": [{"sorte": "  "}]}).status_code == 422


def test_recipe_search(client):
    names = [r["name"] for r in client.get("/api/recipes", params={"q": "tequila"}).json()]
    assert "Margarita" in names and "Mojito" not in names
    assert [r["name"] for r in client.get("/api/recipes", params={"q": "moji"}).json()] == ["Mojito"] or \
        "Mojito" in [r["name"] for r in client.get("/api/recipes", params={"q": "moji"}).json()]


def test_sorten_merge_products_and_recipes(client, locations):
    pid = mk(client, "Bombay", sorte="gin")
    book(client, pid, locations["vorratsschrank"])
    mk(client, "Leere Flasche", sorte="Gin")
    sorten = {s["name"].casefold(): s for s in client.get("/api/sorten").json()}
    gin = sorten["gin"]
    assert gin["products"] == 2 and gin["in_stock"] is True and gin["recipes"] >= 3
    assert sorten["tonic water"]["products"] == 0 and sorten["tonic water"]["recipes"] >= 1


def test_search_finds_product_by_sorte(client):
    mk(client, "Bacardi Carta Blanca", sorte="Weißer Rum")
    names = [p["name"] for p in client.get("/api/products", params={"q": "rum"}).json()]
    assert names == ["Bacardi Carta Blanca"]


def test_broken_seed_does_not_block_start(make_client, monkeypatch):
    import app.services.recipes as rec

    def boom(session):
        raise ModuleNotFoundError("simuliert")

    monkeypatch.setattr(rec, "seed_standard_recipes", boom)
    with make_client() as c:  # App startet trotzdem
        assert c.get("/api/locations").status_code == 200
        assert c.get("/api/recipes").json() == []
    monkeypatch.undo()
    with make_client() as c:  # nächster Start holt die Rezepte nach
        assert len(c.get("/api/recipes").json()) >= 25


def test_product_can_be_created_with_sorte(client):
    r = client.post("/api/products", json={"name": "Bacardi Carta Blanca", "sorte": "  Weißer   Rum "})
    assert r.status_code == 201
    assert r.json()["sorte"] == "Weißer Rum"
    r = client.post("/api/products", json={"name": "Ohne Sorte", "sorte": "  "})
    assert r.json()["sorte"] is None


def test_product_can_be_edited_and_deleted_only_without_stock(client, locations):
    pid = mk(client, "Cola", unit="Stk")
    r = client.patch(f"/api/products/{pid}", json={"name": " Cola Zero ", "unit": "ml", "package_size": "100 ml", "brand": ""})
    assert r.status_code == 200
    body = r.json()
    assert (body["name"], body["unit"], body["package_size"], body["brand"]) == ("Cola Zero", "ml", "100 ml", None)
    book(client, pid, next(iter(locations.values())), 2)
    assert client.delete(f"/api/products/{pid}").status_code == 409
    batch = client.get(f"/api/products/{pid}").json()["batches"][0]
    assert client.post(f"/api/stock/{batch['id']}/consume", json={"quantity": 2}).status_code == 200
    assert client.delete(f"/api/products/{pid}").status_code == 204
    assert client.get(f"/api/products/{pid}").status_code == 404
