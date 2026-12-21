"""Ein- und Ausbuchungen von Bestandschargen."""

from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from ..errors import ConflictError, NotFoundError
from ..models import Product, StockBatch, StorageLocation, utcnow
from ..schemas import (
    BatchOut,
    BookInRequest,
    ConsumeResult,
    LocationCreate,
    LocationSummary,
    LocationUpdate,
    MoveRequest,
    ProductWithStock,
)
from .products import batch_sort_key, get_product, to_product_with_stock
from .revision import bump_revision

EPS = 1e-9
EXPIRY_WARNING_DAYS = 3


def _round(q: float) -> float:
    return round(q, 3)


def get_location(session: Session, location_id: int) -> StorageLocation:
    loc = session.get(StorageLocation, location_id)
    if loc is None:
        raise NotFoundError("Lagerort nicht gefunden")
    return loc


def list_locations(session: Session) -> list[StorageLocation]:
    return list(session.scalars(select(StorageLocation).order_by(StorageLocation.sort_order)))


def _check_name_free(session: Session, name: str, exclude_id: int | None = None) -> None:
    for loc in list_locations(session):
        if loc.id != exclude_id and loc.name.casefold() == name.casefold():
            raise ConflictError(f"Einen Lagerort „{name}“ gibt es schon")


def create_location(session: Session, data: LocationCreate) -> StorageLocation:
    _check_name_free(session, data.name)
    existing = list_locations(session)
    keys = {loc.key for loc in existing}
    n = len(existing) + 1
    while f"ort-{n}" in keys:
        n += 1
    loc = StorageLocation(
        key=f"ort-{n}",
        name=data.name,
        icon=data.icon,
        color=data.color,
        sort_order=max((l.sort_order for l in existing), default=0) + 1,
    )
    session.add(loc)
    bump_revision(session)
    session.commit()
    session.refresh(loc)
    return loc


def update_location(session: Session, location_id: int, data: LocationUpdate) -> StorageLocation:
    loc = get_location(session, location_id)
    if data.name is not None:
        _check_name_free(session, data.name, exclude_id=loc.id)
        loc.name = data.name
    if data.icon is not None:
        loc.icon = data.icon
    if data.color is not None:
        loc.color = data.color
    bump_revision(session)
    session.commit()
    return loc


def delete_location(session: Session, location_id: int) -> None:
    """Löscht einen Lagerort – nur wenn er leer ist und nicht der letzte."""
    loc = get_location(session, location_id)
    count = session.scalar(
        select(func.count(func.distinct(StockBatch.product_id))).where(StockBatch.location_id == loc.id)
    )
    if count:
        noun = "1 Produkt" if count == 1 else f"{count} Produkte"
        raise ConflictError(f"Im {loc.name} liegt noch {noun}. Bitte erst umlagern oder ausbuchen.")
    if len(list_locations(session)) <= 1:
        raise ConflictError("Mindestens ein Lagerort muss bleiben")
    session.delete(loc)
    bump_revision(session)
    session.commit()


def reorder_locations(session: Session, ids: list[int]) -> None:
    locations = {loc.id: loc for loc in list_locations(session)}
    if sorted(ids) != sorted(locations):
        raise ConflictError("Die Reihenfolge muss alle Lagerorte genau einmal enthalten")
    for i, loc_id in enumerate(ids, start=1):
        locations[loc_id].sort_order = i
    bump_revision(session)
    session.commit()


def location_summaries(
    session: Session, today: date | None = None, warning_days: int = EXPIRY_WARNING_DAYS
) -> list[LocationSummary]:
    today = today or date.today()
    soon = today + timedelta(days=warning_days)
    out: list[LocationSummary] = []
    batches = list(session.scalars(select(StockBatch)))
    for loc in list_locations(session):
        own = [b for b in batches if b.location_id == loc.id]
        summary = LocationSummary.model_validate(loc, from_attributes=True)
        summary.batch_count = len(own)
        summary.product_count = len({b.product_id for b in own})
        summary.expired = sum(1 for b in own if b.best_before and b.best_before < today)
        summary.expiring_soon = sum(1 for b in own if b.best_before and today <= b.best_before <= soon)
        out.append(summary)
    return out


def location_stock(session: Session, location_id: int) -> list[ProductWithStock]:
    get_location(session, location_id)
    products = session.scalars(
        select(Product)
        .join(StockBatch)
        .where(StockBatch.location_id == location_id)
        .options(selectinload(Product.batches))
        .distinct()
    ).all()
    items = [to_product_with_stock(p, location_id) for p in products]
    # Bald ablaufende zuerst, danach alphabetisch
    items.sort(key=lambda p: (p.next_best_before is None, p.next_best_before or date.max, p.name.lower()))
    return items


def _add_to_batch(
    session: Session, product_id: int, location_id: int, quantity: float, best_before: date | None
) -> StockBatch:
    """Fügt eine Menge hinzu (ohne Commit). Wird dasselbe Produkt am selben Tag
    mit gleichem MHD in denselben Lagerort gebucht, wird die vorhandene Charge
    erhöht (z. B. drei Joghurts nacheinander gescannt = eine Charge)."""
    now = utcnow()
    start_of_day = now.replace(hour=0, minute=0, second=0, microsecond=0)
    stmt = select(StockBatch).where(
        StockBatch.product_id == product_id,
        StockBatch.location_id == location_id,
        StockBatch.created_at >= start_of_day,
    )
    stmt = stmt.where(StockBatch.best_before.is_(None) if best_before is None else StockBatch.best_before == best_before)
    batch = session.scalars(stmt.order_by(StockBatch.id)).first()

    if batch is not None:
        batch.quantity = _round(batch.quantity + quantity)
    else:
        batch = StockBatch(
            product_id=product_id,
            location_id=location_id,
            quantity=_round(quantity),
            best_before=best_before,
            created_at=now,
        )
        session.add(batch)
    return batch


def book_in(session: Session, req: BookInRequest) -> StockBatch:
    """Bucht eine Menge ein."""
    get_product(session, req.product_id)
    get_location(session, req.location_id)
    batch = _add_to_batch(session, req.product_id, req.location_id, req.quantity, req.best_before)
    bump_revision(session)
    session.commit()
    session.refresh(batch)
    return batch


def consume_batch(session: Session, batch_id: int, quantity: float) -> StockBatch | None:
    """Bucht von einer Charge aus. Bei Menge 0 wird die Charge gelöscht
    und ``None`` zurückgegeben."""
    batch = session.get(StockBatch, batch_id)
    if batch is None:
        raise NotFoundError("Charge nicht gefunden")
    if quantity > batch.quantity + EPS:
        raise ConflictError(f"Nicht genug Bestand (vorhanden: {batch.quantity:g})")
    remaining = _round(batch.quantity - quantity)
    if remaining <= EPS:
        session.delete(batch)
        result = None
    else:
        batch.quantity = remaining
        result = batch
    bump_revision(session)
    session.commit()
    return result


def delete_batch(session: Session, batch_id: int) -> None:
    batch = session.get(StockBatch, batch_id)
    if batch is None:
        raise NotFoundError("Charge nicht gefunden")
    session.delete(batch)
    bump_revision(session)
    session.commit()


def consume_product(
    session: Session, product_id: int, quantity: float, location_id: int | None = None
) -> ConsumeResult:
    """Bucht nach dem Prinzip "First Expired, First Out" aus: Chargen mit dem
    ältesten MHD werden zuerst verbraucht."""
    product = get_product(session, product_id)
    if location_id is not None:
        get_location(session, location_id)
    batches = [b for b in product.batches if location_id is None or b.location_id == location_id]
    batches.sort(key=batch_sort_key)
    available = sum(b.quantity for b in batches)
    if quantity > available + EPS:
        raise ConflictError(f"Nicht genug Bestand (vorhanden: {available:g})")

    left = quantity
    for b in batches:
        if left <= EPS:
            break
        take = min(b.quantity, left)
        left = _round(left - take)
        rest = _round(b.quantity - take)
        if rest <= EPS:
            session.delete(b)
        else:
            b.quantity = rest
    bump_revision(session)
    session.commit()

    fresh = get_product(session, product_id)
    remaining = [b for b in fresh.batches if location_id is None or b.location_id == location_id]
    remaining.sort(key=batch_sort_key)
    return ConsumeResult(
        consumed=_round(quantity),
        remaining_total=_round(sum(b.quantity for b in remaining)),
        batches=[BatchOut.model_validate(b) for b in remaining],
    )


def move_stock(session: Session, req: MoveRequest) -> ProductWithStock:
    """Lagert eine Menge von einem Lagerort in einen anderen um.

    Aus dem Quell-Lagerort wird nach MHD ausgebucht (älteste zuerst). Im Ziel
    behält jede Teilmenge ihr bisheriges MHD (keep_best_before) oder die ganze
    Menge bekommt das neu angegebene MHD. Beides passiert in einer einzigen
    Transaktion: Schlägt etwas fehl, bleibt der Bestand unverändert. Der
    Gesamtbestand des Produkts ändert sich nicht."""
    product = get_product(session, req.product_id)
    get_location(session, req.from_location_id)
    get_location(session, req.to_location_id)

    source = sorted((b for b in product.batches if b.location_id == req.from_location_id), key=batch_sort_key)
    available = sum(b.quantity for b in source)
    if req.quantity > available + EPS:
        raise ConflictError(f"Nicht genug Bestand im Quell-Lagerort (vorhanden: {available:g})")

    left = req.quantity
    taken: list[tuple[float, date | None]] = []
    for b in source:
        if left <= EPS:
            break
        take = min(b.quantity, left)
        left = _round(left - take)
        taken.append((take, b.best_before))
        rest = _round(b.quantity - take)
        if rest <= EPS:
            session.delete(b)
        else:
            b.quantity = rest
    session.flush()
    if req.keep_best_before:
        for take, mhd in taken:
            _add_to_batch(session, req.product_id, req.to_location_id, take, mhd)
    else:
        _add_to_batch(session, req.product_id, req.to_location_id, req.quantity, req.best_before)
    bump_revision(session)
    session.commit()
    return to_product_with_stock(get_product(session, req.product_id))
