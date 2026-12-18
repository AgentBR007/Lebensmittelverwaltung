from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..config import Settings
from ..deps import get_app_settings, get_session
from ..schemas import LocationSummary, ProductWithStock
from ..services import stock as stock_service

router = APIRouter(prefix="/locations", tags=["Lagerorte"])


@router.get("", response_model=list[LocationSummary])
def list_locations(session: Session = Depends(get_session), settings: Settings = Depends(get_app_settings)):
    return stock_service.location_summaries(session, warning_days=settings.expiry_warning_days)


@router.get("/{location_id}/stock", response_model=list[ProductWithStock])
def location_stock(location_id: int, session: Session = Depends(get_session)):
    return stock_service.location_stock(session, location_id)
