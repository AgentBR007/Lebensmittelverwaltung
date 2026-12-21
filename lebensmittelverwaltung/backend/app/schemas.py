"""Pydantic-Schemas für Ein- und Ausgabe der REST-API."""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .gtin import is_valid_barcode, normalize_barcode

Unit = Literal["Stk", "g", "kg", "ml", "l", "Pkg"]


class LocationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    key: str
    name: str
    icon: str
    color: str
    sort_order: int


LOCATION_ICONS = ("fridge", "freezer", "pantry", "drinks", "bar", "box", "basket", "cellar")
LOCATION_COLORS = ("petrol", "blau", "ocker", "gruen", "beere", "violett", "rost", "grau")
LocationIcon = Literal[LOCATION_ICONS]  # type: ignore[valid-type]
LocationColor = Literal[LOCATION_COLORS]  # type: ignore[valid-type]


class LocationCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    icon: LocationIcon = "box"
    color: LocationColor = "grau"

    @field_validator("name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("Name darf nicht leer sein")
        return v


class LocationUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=60)
    icon: LocationIcon | None = None
    color: LocationColor | None = None

    @field_validator("name")
    @classmethod
    def _strip(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = " ".join(v.split())
        if not v:
            raise ValueError("Name darf nicht leer sein")
        return v


class LocationOrder(BaseModel):
    ids: list[int] = Field(min_length=1)


class LocationSummary(LocationOut):
    product_count: int = 0
    batch_count: int = 0
    expiring_soon: int = 0  # MHD in den nächsten 3 Tagen
    expired: int = 0


class ProductBase(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    brand: str | None = Field(default=None, max_length=200)
    image_url: str | None = Field(default=None, max_length=500)
    package_size: str | None = Field(default=None, max_length=100)
    unit: Unit = "Stk"
    min_stock: float | None = Field(default=None, ge=0, le=100000)
    # Inhalt einer Flasche/Packung in der Einheit (z. B. 700 bei ml)
    package_amount: float | None = Field(default=None, gt=0, le=100000)

    @field_validator("name")
    @classmethod
    def _strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name darf nicht leer sein")
        return v

    @field_validator("brand", "package_size", "image_url")
    @classmethod
    def _empty_to_none(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        return v or None

    @field_validator("image_url")
    @classmethod
    def _https_only(cls, v: str | None) -> str | None:
        if v and not v.startswith("https://"):
            raise ValueError("Bild-URL muss mit https:// beginnen")
        return v


class ProductCreate(ProductBase):
    barcode: str | None = None
    source: Literal["off", "manual"] = "manual"
    sorte: str | None = Field(default=None, max_length=80)

    @field_validator("sorte")
    @classmethod
    def _clean_sorte(cls, v: str | None) -> str | None:
        return " ".join((v or "").split()) or None

    @field_validator("barcode")
    @classmethod
    def _check_barcode(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        v = normalize_barcode(v)
        if not is_valid_barcode(v):
            raise ValueError("Ungültiger Barcode (Prüfziffer falsch)")
        return v


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    brand: str | None = Field(default=None, max_length=200)
    package_size: str | None = Field(default=None, max_length=100)
    unit: Unit | None = None
    # null oder 0 = Flaschen-/Packungsinhalt entfernen
    package_amount: float | None = Field(default=None, ge=0, le=100000)
    # null oder 0 = Mindestbestand entfernen
    min_stock: float | None = Field(default=None, ge=0, le=100000)
    # null oder "" = Sorte entfernen
    sorte: str | None = Field(default=None, max_length=80)


class BatchOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    location_id: int
    quantity: float
    best_before: date | None
    created_at: datetime


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    barcode: str | None
    name: str
    brand: str | None
    image_url: str | None
    package_size: str | None
    unit: str
    package_amount: float | None = None
    min_stock: float | None = None
    sorte: str | None = None
    source: str
    created_at: datetime


class ProductWithStock(ProductOut):
    total_quantity: float = 0
    below_min_stock: bool = False
    next_best_before: date | None = None
    batches: list[BatchOut] = []


class ProductSuggestion(BaseModel):
    """Vorschlag aus Open Food Facts – noch nicht lokal gespeichert."""

    barcode: str
    name: str | None = None
    brand: str | None = None
    image_url: str | None = None
    package_size: str | None = None


LookupStatus = Literal["local", "found", "not_found", "unavailable", "invalid"]


class LookupResult(BaseModel):
    barcode: str
    status: LookupStatus
    product: ProductWithStock | None = None
    suggestion: ProductSuggestion | None = None
    from_cache: bool = False
    message: str | None = None


class BookInRequest(BaseModel):
    product_id: int
    location_id: int
    quantity: float = Field(gt=0, le=100000)
    best_before: date | None = None


class MoveRequest(BaseModel):
    """Umlagern: Menge von einem Lagerort in einen anderen.

    keep_best_before=True: jede umgelagerte Teilmenge behält ihr eigenes MHD
    (drei Flaschen mit drei MHDs bleiben drei MHDs). Sonst bekommt die ganze
    Menge das neu angegebene MHD (None = ohne MHD), z. B. beim Auftauen."""

    product_id: int
    from_location_id: int
    to_location_id: int
    quantity: float = Field(gt=0, le=100000)
    best_before: date | None = None
    keep_best_before: bool = False

    @model_validator(mode="after")
    def _different_locations(self):
        if self.from_location_id == self.to_location_id:
            raise ValueError("Quell- und Ziel-Lagerort müssen verschieden sein")
        return self


class ConsumeRequest(BaseModel):
    quantity: float = Field(gt=0, le=100000)


class ConsumeProductRequest(BaseModel):
    quantity: float = Field(gt=0, le=100000)
    location_id: int | None = None  # None = alle Lagerorte


class ConsumeResult(BaseModel):
    consumed: float
    remaining_total: float
    batches: list[BatchOut]


class RevisionOut(BaseModel):
    revision: int


class HealthOut(BaseModel):
    status: Literal["ok"]
    version: str
    database: str


# ---------- Sorten und Rezepte ----------


def _clean(v: str | None) -> str | None:
    if v is None:
        return None
    v = " ".join(v.split())
    return v or None


class SorteOut(BaseModel):
    name: str
    products: int = 0  # Produkte mit dieser Sorte
    in_stock: bool = False  # davon etwas im Bestand
    recipes: int = 0  # Rezepte, die sie verwenden


class IngredientIn(BaseModel):
    sorte: str = Field(min_length=1, max_length=80)
    amount: float | None = Field(default=None, ge=0, le=10000)
    unit: str | None = Field(default=None, max_length=20)
    note: str | None = Field(default=None, max_length=120)
    optional: bool = False

    @field_validator("sorte")
    @classmethod
    def _sorte(cls, v: str) -> str:
        v = _clean(v)
        if not v:
            raise ValueError("Sorte darf nicht leer sein")
        return v

    @field_validator("unit", "note")
    @classmethod
    def _opt(cls, v: str | None) -> str | None:
        return _clean(v)


class RecipeIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    glass: str | None = Field(default=None, max_length=60)
    instructions: str | None = Field(default=None, max_length=4000)
    alcohol_free: bool = False
    ingredients: list[IngredientIn] = Field(min_length=1, max_length=30)

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = _clean(v)
        if not v:
            raise ValueError("Name darf nicht leer sein")
        return v

    @field_validator("glass")
    @classmethod
    def _glass(cls, v: str | None) -> str | None:
        return _clean(v)

    @field_validator("instructions")
    @classmethod
    def _instr(cls, v: str | None) -> str | None:
        return v.strip() or None if v is not None else None


class MatchingProduct(BaseModel):
    id: int
    name: str
    quantity: float
    unit: str
    locations: list[str]


class IngredientOut(BaseModel):
    sorte: str
    amount: float | None
    unit: str | None
    note: str | None
    optional: bool
    available: bool
    always_available: bool = False
    products: list[MatchingProduct] = []


class RecipeSummary(BaseModel):
    id: int
    name: str
    kind: str
    glass: str | None
    alcohol_free: bool
    source: str
    missing: list[str]  # fehlende Pflichtzutaten
    ingredient_count: int


class RecipeDetail(RecipeSummary):
    instructions: str | None
    ingredients: list[IngredientOut]
