from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from ..config import Settings
from ..deps import get_app_settings, get_session
from ..schemas import LocationCreate, LocationOrder, LocationOut, LocationSummary, LocationUpdate, ProductWithStock
from ..services import stock as stock_service

router = APIRouter(prefix="/locations", tags=["Lagerorte"])


@router.get("", response_model=list[LocationSummary])
def list_locations(session: Session = Depends(get_session), settings: Settings = Depends(get_app_settings)):
    return stock_service.location_summaries(session, warning_days=settings.expiry_warning_days)


@router.post("", response_model=LocationOut, status_code=status.HTTP_201_CREATED)
def create_location(data: LocationCreate, session: Session = Depends(get_session)):
    """Neuen Lagerort anlegen (wird hinten angehängt)."""
    return stock_service.create_location(session, data)


@router.put("/order", status_code=status.HTTP_204_NO_CONTENT)
def reorder(data: LocationOrder, session: Session = Depends(get_session)):
    """Reihenfolge setzen: alle Lagerort-IDs in der gewünschten Reihenfolge."""
    stock_service.reorder_locations(session, data.ids)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/{location_id}", response_model=LocationOut)
def update_location(location_id: int, data: LocationUpdate, session: Session = Depends(get_session)):
    """Name, Symbol oder Farbe ändern."""
    return stock_service.update_location(session, location_id, data)


@router.delete("/{location_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_location(location_id: int, session: Session = Depends(get_session)):
    """Leeren Lagerort löschen."""
    stock_service.delete_location(session, location_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{location_id}/stock", response_model=list[ProductWithStock])
def location_stock(location_id: int, session: Session = Depends(get_session)):
    return stock_service.location_stock(session, location_id)
