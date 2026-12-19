"""Datenmodell.

Produkte (Stammdaten) und Bestandschargen (konkreter Bestand) sind getrennt:
Ein Produkt kann beliebig viele Chargen in verschiedenen Lagerorten haben.
"""

from datetime import date, datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class StorageLocation(Base):
    """Lagerort, z. B. Kühlschrank. Beim allerersten Start werden vier Standardorte
    angelegt, danach lassen sie sich frei anlegen, umbenennen und löschen."""

    __tablename__ = "storage_locations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    key: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    icon: Mapped[str] = mapped_column(String(50), nullable=False, default="box")
    color: Mapped[str] = mapped_column(String(30), nullable=False, default="grau")
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    batches: Mapped[list["StockBatch"]] = relationship(back_populates="location")


class Product(Base):
    """Produkt-Stammdaten. Ein Barcode ist eindeutig (UNIQUE) – doppelte Anlage
    ist auf Datenbankebene ausgeschlossen. Produkte ohne Barcode sind erlaubt."""

    __tablename__ = "products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    barcode: Mapped[str | None] = mapped_column(String(14), unique=True, nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    brand: Mapped[str | None] = mapped_column(String(200), nullable=True)
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    package_size: Mapped[str | None] = mapped_column(String(100), nullable=True)  # z. B. "500 g"
    unit: Mapped[str] = mapped_column(String(10), nullable=False, default="Stk")
    # Mindestbestand über alle Lagerorte; NULL = nicht überwacht
    min_stock: Mapped[float | None] = mapped_column(Float, nullable=True)
    source: Mapped[str] = mapped_column(String(20), nullable=False, default="manual")  # "off" | "manual"
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    batches: Mapped[list["StockBatch"]] = relationship(
        back_populates="product", cascade="all, delete-orphan"
    )


class StockBatch(Base):
    """Bestandscharge: eine eingebuchte Menge eines Produkts an einem Lagerort."""

    __tablename__ = "stock_batches"
    __table_args__ = (CheckConstraint("quantity > 0", name="ck_batch_quantity_positive"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    location_id: Mapped[int] = mapped_column(
        ForeignKey("storage_locations.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    best_before: Mapped[date | None] = mapped_column(Date, nullable=True)  # MHD
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)

    product: Mapped[Product] = relationship(back_populates="batches")
    location: Mapped[StorageLocation] = relationship(back_populates="batches")


class OffCacheEntry(Base):
    """Lokaler Zwischenspeicher für Open-Food-Facts-Antworten."""

    __tablename__ = "off_cache"

    barcode: Mapped[str] = mapped_column(String(14), primary_key=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False)  # "found" | "not_found"
    payload: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON der Produktdaten
    fetched_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)


class Meta(Base):
    """Schlüssel/Wert-Tabelle, u. a. für die Änderungs-Revision (Geräte-Sync)."""

    __tablename__ = "meta"

    key: Mapped[str] = mapped_column(String(50), primary_key=True)
    value: Mapped[str] = mapped_column(String(200), nullable=False)
