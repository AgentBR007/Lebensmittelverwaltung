from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from ..config import Settings
from ..deps import get_app_settings, get_off_client, get_session
from ..schemas import (
    ConsumeProductRequest,
    ConsumeResult,
    LookupResult,
    ProductCreate,
    ProductUpdate,
    ProductWithStock,
)
from ..services import products as product_service
from ..services import stock as stock_service
from ..services.off_client import OpenFoodFactsClient

router = APIRouter(prefix="/products", tags=["Produkte"])


@router.get("", response_model=list[ProductWithStock])
def search_products(
    q: str = Query("", max_length=100, description="Suchbegriff (Name, Marke, Barcode)"),
    in_stock: bool = Query(False, description="nur Produkte, die gerade vorrätig sind"),
    with_min_stock: bool = Query(False, description="nur Produkte mit Mindestbestand"),
    session: Session = Depends(get_session),
):
    """Alle bekannten Produkte, auf Wunsch gefiltert. Ohne Filter auch Produkte mit Bestand 0."""
    return product_service.search_products(
        session, q, only_in_stock=in_stock, only_with_min_stock=with_min_stock
    )


@router.get("/lookup/{barcode}", response_model=LookupResult)
def lookup(
    barcode: str,
    session: Session = Depends(get_session),
    off: OpenFoodFactsClient = Depends(get_off_client),
    settings: Settings = Depends(get_app_settings),
):
    """Sucht einen Barcode: lokal → Cache → Open Food Facts.
    Antwortet auch bei API-Ausfall mit 200 und ``status="unavailable"``."""
    return product_service.lookup_barcode(session, off, settings, barcode)


@router.post(
    "",
    response_model=ProductWithStock,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "Barcode bereits bekannt – vorhandenes Produkt"}},
)
def create_product(data: ProductCreate, response: Response, session: Session = Depends(get_session)):
    product, created = product_service.get_or_create_product(session, data)
    if not created:
        response.status_code = status.HTTP_200_OK
    return product_service.to_product_with_stock(product)


@router.get("/{product_id}", response_model=ProductWithStock)
def get_product(product_id: int, session: Session = Depends(get_session)):
    return product_service.to_product_with_stock(product_service.get_product(session, product_id))


@router.patch("/{product_id}", response_model=ProductWithStock)
def update_product(product_id: int, data: ProductUpdate, session: Session = Depends(get_session)):
    return product_service.to_product_with_stock(product_service.update_product(session, product_id, data))


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_product(product_id: int, session: Session = Depends(get_session)):
    """Löscht ein Produkt, das nicht mehr im Bestand ist (z. B. falsch angelegt)."""
    product_service.delete_product(session, product_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{product_id}/consume", response_model=ConsumeResult)
def consume_product(product_id: int, data: ConsumeProductRequest, session: Session = Depends(get_session)):
    """Ausbuchen nach MHD (ältestes zuerst), optional auf einen Lagerort beschränkt."""
    return stock_service.consume_product(session, product_id, data.quantity, data.location_id)
