"""Produktsuche (lokal → Cache → Open Food Facts) und Produktanlage."""

from __future__ import annotations

import json
import unicodedata
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from ..config import Settings
from ..errors import ConflictError, NotFoundError
from ..packages import MEASURED_UNITS, parse_package_amount
from ..gtin import is_valid_barcode, normalize_barcode
from ..models import OffCacheEntry, Product, StockBatch, utcnow
from ..schemas import (
    BatchOut,
    LookupResult,
    ProductCreate,
    ProductSuggestion,
    ProductUpdate,
    ProductWithStock,
)
from .off_client import OpenFoodFactsClient
from .revision import bump_revision


def batch_sort_key(b: StockBatch):
    """Älteste MHDs zuerst, Chargen ohne MHD zuletzt, dann nach Einbuchung."""
    return (b.best_before is None, b.best_before or b.created_at.date(), b.created_at, b.id)


def to_product_with_stock(product: Product, location_id: int | None = None) -> ProductWithStock:
    batches = [b for b in product.batches if location_id is None or b.location_id == location_id]
    batches.sort(key=batch_sort_key)
    dated = [b.best_before for b in batches if b.best_before]
    out = ProductWithStock.model_validate(product, from_attributes=True)
    out.batches = [BatchOut.model_validate(b) for b in batches]
    out.total_quantity = round(sum(b.quantity for b in batches), 3)
    out.next_best_before = min(dated) if dated else None
    # Mindestbestand gilt für alle Lagerorte zusammen
    total_all = sum(b.quantity for b in product.batches)
    out.below_min_stock = bool(product.min_stock) and total_all < product.min_stock - 1e-9
    return out


def get_product(session: Session, product_id: int) -> Product:
    product = session.scalar(
        select(Product)
        .where(Product.id == product_id)
        .options(selectinload(Product.batches))
        # Identity-Map auffrischen, damit gelöschte/geänderte Chargen nicht veraltet bleiben
        .execution_options(populate_existing=True)
    )
    if product is None:
        raise NotFoundError("Produkt nicht gefunden")
    return product


def find_by_barcode(session: Session, barcode: str) -> Product | None:
    return session.scalar(
        select(Product)
        .where(Product.barcode == barcode)
        .options(selectinload(Product.batches))
        .execution_options(populate_existing=True)
    )


def _cache_is_fresh(entry: OffCacheEntry, settings: Settings) -> bool:
    days = settings.off_cache_days_found if entry.status == "found" else settings.off_cache_days_not_found
    return utcnow() - entry.fetched_at < timedelta(days=days)


def _suggestion_from_cache(entry: OffCacheEntry) -> ProductSuggestion | None:
    if entry.status != "found" or not entry.payload:
        return None
    try:
        return ProductSuggestion.model_validate(json.loads(entry.payload))
    except (ValueError, TypeError):
        return None


def lookup_barcode(
    session: Session, off: OpenFoodFactsClient, settings: Settings, raw_barcode: str
) -> LookupResult:
    barcode = normalize_barcode(raw_barcode)
    if not is_valid_barcode(barcode):
        return LookupResult(barcode=barcode, status="invalid", message="Ungültiger Barcode")

    # 1) Bereits als Produkt bekannt → keine externe Abfrage nötig
    product = find_by_barcode(session, barcode)
    if product is not None:
        return LookupResult(barcode=barcode, status="local", product=to_product_with_stock(product))

    # 2) Frischer Cache-Eintrag
    cached = session.get(OffCacheEntry, barcode)
    if cached is not None and _cache_is_fresh(cached, settings):
        if cached.status == "found":
            return LookupResult(
                barcode=barcode, status="found", suggestion=_suggestion_from_cache(cached), from_cache=True
            )
        return LookupResult(barcode=barcode, status="not_found", from_cache=True)

    # 3) Open Food Facts abfragen
    result = off.fetch(barcode)
    if result.status == "error":
        # Ausfall: notfalls veralteten Cache verwenden, sonst manuelle Erfassung
        if cached is not None and cached.status == "found":
            return LookupResult(
                barcode=barcode,
                status="found",
                suggestion=_suggestion_from_cache(cached),
                from_cache=True,
                message="Open Food Facts nicht erreichbar – gespeicherte Daten verwendet",
            )
        return LookupResult(
            barcode=barcode,
            status="unavailable",
            message=(result.error or "Open Food Facts nicht erreichbar") + " – bitte manuell erfassen",
        )

    payload = json.dumps(result.product.to_dict()) if result.product else None
    if cached is None:
        cached = OffCacheEntry(barcode=barcode, status=result.status, payload=payload)
        session.add(cached)
    else:
        cached.status = result.status
        cached.payload = payload
        cached.fetched_at = utcnow()
    session.commit()

    if result.status == "found" and result.product:
        return LookupResult(
            barcode=barcode, status="found", suggestion=ProductSuggestion(**result.product.to_dict())
        )
    return LookupResult(barcode=barcode, status="not_found")


def get_or_create_product(session: Session, data: ProductCreate) -> tuple[Product, bool]:
    """Legt ein Produkt an. Ist der Barcode schon bekannt, wird das vorhandene
    Produkt zurückgegeben (keine Dublette). Gibt (produkt, neu_angelegt) zurück."""
    if data.barcode:
        existing = find_by_barcode(session, data.barcode)
        if existing is not None:
            return existing, False

    values = data.model_dump()
    if not values.get("min_stock"):
        values["min_stock"] = None
    if values.get("unit") not in MEASURED_UNITS:
        values["package_amount"] = None
    elif not values.get("package_amount"):
        values["package_amount"] = parse_package_amount(values.get("package_size"), values["unit"])
    product = Product(**values)
    session.add(product)
    try:
        bump_revision(session)
        session.commit()
    except IntegrityError:
        # Zwei Geräte haben gleichzeitig denselben Barcode angelegt
        session.rollback()
        existing = find_by_barcode(session, data.barcode) if data.barcode else None
        if existing is None:
            raise
        return existing, False
    return get_product(session, product.id), True


def update_product(session: Session, product_id: int, data: ProductUpdate) -> Product:
    product = get_product(session, product_id)
    for field, value in data.model_dump(exclude_unset=True).items():
        if field in ("min_stock", "package_amount"):
            value = value or None  # 0 = entfernen
        elif field == "name":
            if value is None or not value.strip():
                continue
            value = value.strip()
        elif field == "unit" and value is None:
            continue
        elif field == "sorte":
            value = " ".join((value or "").split()) or None
        elif isinstance(value, str):
            value = value.strip() or None
        setattr(product, field, value)
    if product.unit not in MEASURED_UNITS:
        product.package_amount = None
    bump_revision(session)
    session.commit()
    return get_product(session, product_id)


def delete_product(session: Session, product_id: int) -> None:
    product = get_product(session, product_id)
    if to_product_with_stock(product).total_quantity > 0:
        raise ConflictError("Das Produkt ist noch im Bestand. Bitte erst ausbuchen, dann kann es gelöscht werden.")
    session.delete(product)
    bump_revision(session)
    session.commit()


def _fold(text: str) -> str:
    """Kleinschreibung ohne Akzente/Umlaute: "Käse" → "kase", "Straße" → "strasse"."""
    decomposed = unicodedata.normalize("NFKD", text.casefold())
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def search_products(
    session: Session,
    query: str = "",
    only_in_stock: bool = False,
    only_with_min_stock: bool = False,
    limit: int = 200,
) -> list[ProductWithStock]:
    """Sucht in Name, Marke und Barcode. Alle eingegebenen Wörter müssen vorkommen
    (Reihenfolge egal), Groß-/Kleinschreibung und Umlaute spielen keine Rolle."""
    words = _fold(query).split()
    products = session.scalars(
        select(Product).options(selectinload(Product.batches)).execution_options(populate_existing=True)
    ).all()
    result: list[ProductWithStock] = []
    for p in products:
        if only_with_min_stock and not p.min_stock:
            continue
        item = to_product_with_stock(p)
        if only_in_stock and item.total_quantity <= 0:
            continue
        if words:
            haystack = _fold(" ".join(filter(None, [p.name, p.brand, p.barcode, p.sorte])))
            if not all(w in haystack for w in words):
                continue
        result.append(item)
    # Zuerst Produkte im Bestand, dann alphabetisch
    result.sort(key=lambda x: (x.total_quantity <= 0, _fold(x.name)))
    return result[:limit]
