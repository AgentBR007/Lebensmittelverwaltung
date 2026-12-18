"""FastAPI-Abhängigkeiten (Session, OFF-Client, Einstellungen) aus ``app.state``."""

from collections.abc import Iterator

from fastapi import Request
from sqlalchemy.orm import Session

from .config import Settings
from .services.off_client import OpenFoodFactsClient


def get_session(request: Request) -> Iterator[Session]:
    with request.app.state.session_factory() as session:
        yield session


def get_off_client(request: Request) -> OpenFoodFactsClient:
    return request.app.state.off_client


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings
