"""FastAPI-Anwendung.

Start lokal:  uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import __version__
from .config import Settings, get_settings
from .db import init_db, make_engine, make_session_factory
from .errors import AppError
from .routers import locations, products, recipes, stock, system
from .services.ha_sensors import HomeAssistantPublisher
from .services.off_client import OpenFoodFactsClient

log = logging.getLogger("lebensmittelverwaltung")

CARD_DIR = Path(__file__).parent / "karte"
CARD_FILES = {"vorrat-karte.js", "vorrat-karte-inhalt.js"}


def create_app(
    settings: Settings | None = None,
    off_client: OpenFoodFactsClient | None = None,
    ha_transport=None,
) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        settings.data_dir.mkdir(parents=True, exist_ok=True)
        engine = make_engine(settings.database_url)
        init_db(engine)
        app.state.engine = engine
        app.state.session_factory = make_session_factory(engine)
        app.state.settings = settings
        app.state.off_client = off_client or OpenFoodFactsClient(
            base_url=settings.off_base_url,
            user_agent=settings.off_user_agent,
            timeout=settings.off_timeout_seconds,
            language=settings.off_language,
        )
        log.info("Datenbank: %s", settings.database_path.resolve())
        publisher = None
        if settings.ha_publish and settings.ha_token:
            publisher = HomeAssistantPublisher(
                app.state.session_factory,
                api_url=settings.ha_api_url,
                token=settings.ha_token,
                warning_days=settings.expiry_warning_days,
                interval_seconds=settings.ha_publish_interval_seconds,
                supervisor_url=settings.ha_supervisor_url,
                transport=ha_transport,
            )
            publisher.start()
            log.info("Sensoren werden an Home Assistant gemeldet")
        app.state.ha_publisher = publisher
        yield
        if publisher:
            publisher.stop()
        if off_client is None:
            app.state.off_client.close()
        engine.dispose()

    app = FastAPI(title="Lebensmittelverwaltung", version=__version__, lifespan=lifespan)

    @app.exception_handler(AppError)
    async def _app_error(_: Request, exc: AppError):
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, exc: RequestValidationError):
        msgs = []
        for err in exc.errors():
            field = ".".join(str(p) for p in err.get("loc", []) if p != "body")
            msg = str(err.get("msg", "")).removeprefix("Value error, ")
            msgs.append(f"{field}: {msg}" if field else msg)
        return JSONResponse(status_code=422, content={"detail": "; ".join(msgs) or "Ungültige Eingabe"})

    for r in (system.router, locations.router, products.router, stock.router, recipes.router):
        app.include_router(r, prefix="/api")

    _mount_dashboard_card(app)
    _mount_frontend(app, settings.frontend_dist)
    return app


def _mount_dashboard_card(app: FastAPI) -> None:
    """Dashboard-Karte für Home Assistant (siehe DOCS.md)."""

    @app.get("/karte/{name}", include_in_schema=False)
    def card(name: str):
        if name not in CARD_FILES:
            return JSONResponse(status_code=404, content={"detail": "Nicht gefunden"})
        # no-cache: nach einem Update soll nie eine alte Karte hängen bleiben
        return FileResponse(CARD_DIR / name, media_type="text/javascript", headers={"Cache-Control": "no-cache"})


def _mount_frontend(app: FastAPI, dist: Path | None) -> None:
    """Liefert das gebaute Frontend aus (Produktion / Add-on). In der
    Entwicklung läuft stattdessen der Vite-Dev-Server."""
    if not dist or not (dist / "index.html").is_file():
        return
    index = dist / "index.html"
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    async def spa(path: str):
        if path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": "Nicht gefunden"})
        candidate = (dist / path).resolve()
        if path and candidate.is_file() and dist.resolve() in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(index)


app = create_app()
