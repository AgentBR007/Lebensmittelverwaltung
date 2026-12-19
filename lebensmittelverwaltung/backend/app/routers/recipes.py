from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from ..deps import get_session
from ..schemas import RecipeDetail, RecipeIn, RecipeSummary, SorteOut
from ..services import recipes as service

router = APIRouter(tags=["Rezepte"])


@router.get("/sorten", response_model=list[SorteOut])
def sorten(session: Session = Depends(get_session)):
    """Alle bekannten Sorten (für Vorschläge beim Tippen)."""
    return service.list_sorten(session)


@router.get("/recipes", response_model=list[RecipeSummary])
def list_recipes(q: str = Query("", max_length=100), session: Session = Depends(get_session)):
    """Rezepte, sortiert nach Anzahl fehlender Zutaten."""
    return service.list_recipes(session, q)


@router.post("/recipes", response_model=RecipeDetail, status_code=status.HTTP_201_CREATED)
def create_recipe(data: RecipeIn, session: Session = Depends(get_session)):
    return service.create_recipe(session, data)


@router.get("/recipes/{recipe_id}", response_model=RecipeDetail)
def get_recipe(recipe_id: int, session: Session = Depends(get_session)):
    return service.recipe_detail(session, recipe_id)


@router.put("/recipes/{recipe_id}", response_model=RecipeDetail)
def update_recipe(recipe_id: int, data: RecipeIn, session: Session = Depends(get_session)):
    return service.update_recipe(session, recipe_id, data)


@router.delete("/recipes/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_recipe(recipe_id: int, session: Session = Depends(get_session)):
    service.delete_recipe(session, recipe_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
