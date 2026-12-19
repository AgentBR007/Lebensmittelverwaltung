from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from ..deps import get_session
from ..schemas import BatchOut, BookInRequest, ConsumeRequest, MoveRequest, ProductWithStock
from ..services import stock as stock_service

router = APIRouter(prefix="/stock", tags=["Bestand"])


@router.post("", response_model=BatchOut, status_code=status.HTTP_201_CREATED)
def book_in(data: BookInRequest, session: Session = Depends(get_session)):
    """Einbuchen."""
    return stock_service.book_in(session, data)


@router.post("/move", response_model=ProductWithStock)
def move(data: MoveRequest, session: Session = Depends(get_session)):
    """Umlagern in einen anderen Lagerort (MHD wird neu angegeben)."""
    return stock_service.move_stock(session, data)


@router.post(
    "/{batch_id}/consume",
    response_model=BatchOut | None,
    responses={200: {"description": "Charge nach Ausbuchung; null, wenn aufgebraucht"}},
)
def consume(batch_id: int, data: ConsumeRequest, session: Session = Depends(get_session)):
    """Teilmenge einer Charge ausbuchen."""
    return stock_service.consume_batch(session, batch_id, data.quantity)


@router.delete("/{batch_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete(batch_id: int, session: Session = Depends(get_session)):
    """Charge vollständig ausbuchen."""
    stock_service.delete_batch(session, batch_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
