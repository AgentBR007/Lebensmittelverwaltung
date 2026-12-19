"""Rezepte und Sorten: welche Rezepte gehen mit dem aktuellen Bestand?"""

from __future__ import annotations

from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..errors import NotFoundError
from ..models import Product, Recipe, RecipeIngredient, StorageLocation
from ..schemas import (
    IngredientOut,
    MatchingProduct,
    RecipeDetail,
    RecipeIn,
    RecipeSummary,
    SorteOut,
)
from .products import _fold
from .revision import bump_revision

# Diese Sorten gelten immer als vorhanden
ALWAYS_AVAILABLE = {_fold(s) for s in ("Eiswürfel", "Crushed Ice", "Eis", "Wasser", "Leitungswasser")}


def _stock_by_sorte(session: Session) -> dict[str, list[MatchingProduct]]:
    """Gefaltete Sorte → Produkte dieser Sorte, die im Bestand sind."""
    names = {loc.id: loc.name for loc in session.scalars(select(StorageLocation))}
    products = session.scalars(
        select(Product).where(Product.sorte.is_not(None)).options(selectinload(Product.batches))
    ).all()
    out: dict[str, list[MatchingProduct]] = defaultdict(list)
    for p in products:
        qty = round(sum(b.quantity for b in p.batches), 3)
        if qty <= 0:
            continue
        locs = sorted({names.get(b.location_id, "?") for b in p.batches})
        out[_fold(p.sorte)].append(MatchingProduct(id=p.id, name=p.name, quantity=qty, unit=p.unit, locations=locs))
    return out


def _load(session: Session, recipe_id: int) -> Recipe:
    recipe = session.scalars(
        select(Recipe)
        .where(Recipe.id == recipe_id)
        .options(selectinload(Recipe.ingredients))
        .execution_options(populate_existing=True)
    ).first()
    if recipe is None:
        raise NotFoundError("Rezept nicht gefunden")
    return recipe


def _summary(recipe: Recipe, stock: dict[str, list[MatchingProduct]]) -> RecipeSummary:
    missing: list[str] = []
    for ing in recipe.ingredients:
        key = _fold(ing.sorte)
        if ing.optional or key in ALWAYS_AVAILABLE or stock.get(key):
            continue
        if ing.sorte not in missing:
            missing.append(ing.sorte)
    return RecipeSummary(
        id=recipe.id,
        name=recipe.name,
        kind=recipe.kind,
        glass=recipe.glass,
        alcohol_free=recipe.alcohol_free,
        source=recipe.source,
        missing=missing,
        ingredient_count=len(recipe.ingredients),
    )


def list_recipes(session: Session, query: str = "") -> list[RecipeSummary]:
    stock = _stock_by_sorte(session)
    recipes = session.scalars(select(Recipe).options(selectinload(Recipe.ingredients))).all()
    words = _fold(query).split()
    items = []
    for r in recipes:
        if words:
            hay = _fold(" ".join([r.name, *(i.sorte for i in r.ingredients)]))
            if not all(w in hay for w in words):
                continue
        items.append(_summary(r, stock))
    items.sort(key=lambda s: (len(s.missing), s.name.casefold()))
    return items


def recipe_detail(session: Session, recipe_id: int) -> RecipeDetail:
    recipe = _load(session, recipe_id)
    stock = _stock_by_sorte(session)
    summary = _summary(recipe, stock)
    ingredients = []
    for ing in recipe.ingredients:
        key = _fold(ing.sorte)
        products = stock.get(key, [])
        always = key in ALWAYS_AVAILABLE
        ingredients.append(
            IngredientOut(
                sorte=ing.sorte,
                amount=ing.amount,
                unit=ing.unit,
                note=ing.note,
                optional=ing.optional,
                available=always or bool(products),
                always_available=always,
                products=products,
            )
        )
    return RecipeDetail(**summary.model_dump(), instructions=recipe.instructions, ingredients=ingredients)


def _apply(recipe: Recipe, data: RecipeIn) -> None:
    recipe.name = data.name
    recipe.glass = data.glass
    recipe.instructions = data.instructions
    recipe.alcohol_free = data.alcohol_free
    recipe.ingredients.clear()
    for pos, ing in enumerate(data.ingredients):
        recipe.ingredients.append(RecipeIngredient(position=pos, **ing.model_dump()))


def create_recipe(session: Session, data: RecipeIn) -> RecipeDetail:
    recipe = Recipe(source="eigen")
    _apply(recipe, data)
    session.add(recipe)
    bump_revision(session)
    session.commit()
    return recipe_detail(session, recipe.id)


def update_recipe(session: Session, recipe_id: int, data: RecipeIn) -> RecipeDetail:
    recipe = _load(session, recipe_id)
    _apply(recipe, data)
    bump_revision(session)
    session.commit()
    return recipe_detail(session, recipe_id)


def delete_recipe(session: Session, recipe_id: int) -> None:
    recipe = _load(session, recipe_id)
    session.delete(recipe)
    bump_revision(session)
    session.commit()


def list_sorten(session: Session) -> list[SorteOut]:
    """Alle bekannten Sorten aus Produkten und Rezepten (für die Vorschläge)."""
    merged: dict[str, SorteOut] = {}
    for p in session.scalars(select(Product).where(Product.sorte.is_not(None)).options(selectinload(Product.batches))):
        key = _fold(p.sorte)
        entry = merged.setdefault(key, SorteOut(name=p.sorte))
        entry.products += 1
        if sum(b.quantity for b in p.batches) > 0:
            entry.in_stock = True
    seen: set[tuple[int, str]] = set()
    for ing in session.scalars(select(RecipeIngredient)):
        key = _fold(ing.sorte)
        entry = merged.setdefault(key, SorteOut(name=ing.sorte))
        if (ing.recipe_id, key) not in seen:
            seen.add((ing.recipe_id, key))
            entry.recipes += 1
    return sorted(merged.values(), key=lambda s: s.name.casefold())


def seed_standard_recipes(session: Session) -> None:
    from ..data.standard_recipes import STANDARD_RECIPES

    for item in STANDARD_RECIPES:
        recipe = Recipe(
            name=item["name"],
            glass=item.get("glass"),
            instructions=item.get("instructions"),
            alcohol_free=item.get("alcohol_free", False),
            source="standard",
        )
        for pos, (sorte, amount, unit, note, optional) in enumerate(item["ingredients"]):
            recipe.ingredients.append(
                RecipeIngredient(position=pos, sorte=sorte, amount=amount, unit=unit, note=note, optional=optional)
            )
        session.add(recipe)
