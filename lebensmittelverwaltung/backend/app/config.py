"""Zentrale Konfiguration. Alle Werte lassen sich per Umgebungsvariable
mit dem Präfix ``LMV_`` überschreiben (z. B. ``LMV_DATA_DIR=/data``)."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

from . import __version__


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="LMV_", env_file=".env", extra="ignore")

    # Persistenter Datenordner. Lokal: ./data, im Home-Assistant-Add-on später: /data
    data_dir: Path = Path("./data")
    database_file: str = "lebensmittel.db"

    # Optionale HTTPS-Adresse direkt im Heimnetz (für die Handykamera nötig,
    # wenn Home Assistant selbst nur über http erreichbar ist)
    https_port: int | None = None
    ca_cert_file: Path | None = None

    # MHD-Warnung: so viele Tage vorher gilt ein Produkt als "bald fällig"
    expiry_warning_days: int = 3

    # Sensoren an Home Assistant melden (nur im Add-on; Token setzt der Supervisor)
    ha_publish: bool = False
    ha_api_url: str = "http://supervisor/core/api"
    ha_supervisor_url: str = "http://supervisor"
    ha_token: str | None = None
    ha_publish_interval_seconds: int = 60

    # Gebautes Frontend (wird ausgeliefert, falls vorhanden – für Produktion/Add-on)
    frontend_dist: Path | None = None

    # Open Food Facts
    off_base_url: str = "https://world.openfoodfacts.org"
    off_timeout_seconds: float = 6.0
    off_user_agent: str = f"Lebensmittelverwaltung/{__version__} (privater Haushalt; Home Assistant)"
    off_language: str = "de"
    # Cache-Gültigkeit: gefundene Produkte lange, "nicht gefunden" kurz
    off_cache_days_found: int = 30
    off_cache_days_not_found: int = 3

    @property
    def database_path(self) -> Path:
        return self.data_dir / self.database_file

    @property
    def database_url(self) -> str:
        return f"sqlite:///{self.database_path}"


@lru_cache
def get_settings() -> Settings:
    return Settings()
