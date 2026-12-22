"""Sensoren für Home Assistant.

Das Add-on meldet drei Sensoren an Home Assistant:

- ``sensor.vorrat_unter_mindestbestand``  – Produkte unter ihrem Mindestbestand
- ``sensor.vorrat_mhd_bald``              – Produkte, deren MHD in den nächsten Tagen endet
- ``sensor.vorrat_mhd_abgelaufen``        – Produkte mit abgelaufenem MHD

Dazu kommt ``sensor.vorrat_karte`` für die Dashboard-Karte: Wert = Änderungsstand,
Attribute = Weg zum Add-on. Ändert sich der Wert, lädt die Karte neu.

Wert = Anzahl der Produkte, Attribut ``produkte`` = Liste mit Details.
Ein Hintergrund-Thread meldet sofort nach jeder Änderung und zusätzlich
regelmäßig (damit die Sensoren nach einem Neustart von Home Assistant
schnell wieder da sind und das MHD-Datum über Mitternacht stimmt).
"""

from __future__ import annotations

import json
import logging
import threading
from collections import defaultdict
from datetime import date, timedelta
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload, sessionmaker

from .. import __version__
from ..models import Product, StockBatch, StorageLocation
from .revision import get_revision

log = logging.getLogger(__name__)

ENTITY_MIN_STOCK = "sensor.vorrat_unter_mindestbestand"
ENTITY_EXPIRING = "sensor.vorrat_mhd_bald"
ENTITY_EXPIRED = "sensor.vorrat_mhd_abgelaufen"
ENTITY_CARD = "sensor.vorrat_karte"


def _num(q: float) -> float | int:
    """1.0 → 1, 1.5 → 1.5 (schöner in Home Assistant)."""
    q = round(q, 3)
    return int(q) if q == int(q) else q


def _sensor(entity_name: str, icon: str, products: list[dict[str, Any]]) -> dict[str, Any]:
    return {
        "state": str(len(products)),
        "attributes": {
            "friendly_name": entity_name,
            "icon": icon,
            "unit_of_measurement": "Produkte",
            "state_class": "measurement",
            "produkte": products,
            "namen": [p["name"] for p in products],
        },
    }


def compute_sensors(session: Session, today: date | None = None, warning_days: int = 3) -> dict[str, dict[str, Any]]:
    """Berechnet Zustand und Attribute aller Sensoren aus der Datenbank."""
    today = today or date.today()
    soon = today + timedelta(days=warning_days)
    locations = {loc.id: loc.name for loc in session.scalars(select(StorageLocation))}
    products = session.scalars(select(Product).options(selectinload(Product.batches))).all()

    below: list[dict[str, Any]] = []
    for p in products:
        if not p.min_stock:
            continue
        total = sum(b.quantity for b in p.batches)
        if total < p.min_stock - 1e-9:
            below.append(
                {
                    "id": p.id,
                    "name": p.name,
                    "marke": p.brand,
                    "barcode": p.barcode,
                    "bestand": _num(total),
                    "mindestbestand": _num(p.min_stock),
                    "fehlmenge": _num(p.min_stock - total),
                    "einheit": p.unit,
                }
            )
    below.sort(key=lambda x: x["name"].lower())

    def expiry_list(match) -> list[dict[str, Any]]:
        per_product: dict[int, list[StockBatch]] = defaultdict(list)
        by_id = {p.id: p for p in products}
        for p in products:
            for b in p.batches:
                if b.best_before and match(b.best_before):
                    per_product[p.id].append(b)
        out = []
        for pid, batches in per_product.items():
            p = by_id[pid]
            first = min(b.best_before for b in batches)
            out.append(
                {
                    "id": p.id,
                    "name": p.name,
                    "marke": p.brand,
                    "menge": _num(sum(b.quantity for b in batches)),
                    "einheit": p.unit,
                    "mhd": first.isoformat(),
                    "mhd_text": first.strftime("%d.%m.%Y"),
                    "tage": (first - today).days,
                    "lagerorte": sorted({locations.get(b.location_id, "?") for b in batches}),
                }
            )
        out.sort(key=lambda x: (x["mhd"], x["name"].lower()))
        return out

    return {
        ENTITY_MIN_STOCK: _sensor("Vorrat unter Mindestbestand", "mdi:cart-arrow-down", below),
        ENTITY_EXPIRING: _sensor(
            "Vorrat MHD bald fällig", "mdi:calendar-alert", expiry_list(lambda d: today <= d <= soon)
        ),
        ENTITY_EXPIRED: _sensor("Vorrat MHD abgelaufen", "mdi:calendar-remove", expiry_list(lambda d: d < today)),
    }


class HomeAssistantPublisher:
    """Meldet die Sensoren über die Home-Assistant-API (``POST /api/states/<entity>``)."""

    CHECK_SECONDS = 2.0

    def __init__(
        self,
        session_factory: sessionmaker[Session],
        api_url: str,
        token: str,
        warning_days: int = 3,
        interval_seconds: int = 60,
        supervisor_url: str = "http://supervisor",
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self._factory = session_factory
        self._warning_days = warning_days
        self._interval = interval_seconds
        self._supervisor_url = supervisor_url.rstrip("/")
        self._addon: dict[str, str] | None = None
        self._client = httpx.Client(
            base_url=api_url.rstrip("/"),
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            timeout=httpx.Timeout(10.0),
            transport=transport,
        )
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._last_revision: int | None = None
        self._last_payload: str | None = None
        self._failing = False

    # --- Ablauf --------------------------------------------------------------

    def start(self) -> None:
        self._thread = threading.Thread(target=self._run, name="ha-publisher", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=5)
        self._client.close()

    def _run(self) -> None:
        since_full = float(self._interval)  # beim Start sofort melden
        while not self._stop.is_set():
            try:
                with self._factory() as session:
                    revision = get_revision(session)
                changed = revision != self._last_revision
                if changed or since_full >= self._interval:
                    self.publish_once(force=since_full >= self._interval)
                    self._last_revision = revision
                    since_full = 0.0
            except Exception:  # noqa: BLE001 - der Thread darf nie sterben
                log.exception("Fehler beim Melden an Home Assistant")
            self._stop.wait(self.CHECK_SECONDS)
            since_full += self.CHECK_SECONDS

    # --- Melden --------------------------------------------------------------

    def publish_once(self, force: bool = True) -> bool:
        """Berechnet und meldet alle Sensoren. Gibt True zurück, wenn alles ankam."""
        with self._factory() as session:
            sensors = compute_sensors(session, warning_days=self._warning_days)
            revision = get_revision(session)
        if card := self._card_sensor(revision):
            sensors[ENTITY_CARD] = card
        payload = json.dumps(sensors, sort_keys=True, ensure_ascii=False)
        if not force and payload == self._last_payload:
            return True
        ok = True
        for entity_id, body in sensors.items():
            try:
                resp = self._client.post(f"/states/{entity_id}", json=body)
                if resp.status_code >= 400:
                    ok = False
                    self._log_failure(f"Home Assistant antwortet {resp.status_code} für {entity_id}")
            except httpx.HTTPError as exc:
                ok = False
                self._log_failure(f"Home Assistant nicht erreichbar: {exc}")
                break
        if ok:
            if self._failing:
                log.info("Verbindung zu Home Assistant wieder ok")
            self._failing = False
            self._last_payload = payload
        return ok

    def _card_sensor(self, revision: int) -> dict[str, Any] | None:
        """Sagt der Dashboard-Karte, unter welchem Pfad das Add-on erreichbar ist."""
        if self._addon is None:
            try:
                resp = self._client.get(f"{self._supervisor_url}/addons/self/info")
                resp.raise_for_status()
                data = resp.json()["data"]
                self._addon = {"slug": data["slug"], "pfad": data["ingress_entry"].rstrip("/")}
            except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError) as exc:
                # Die übrigen Sensoren laufen weiter, nächster Versuch beim nächsten Melden
                log.debug("Add-on-Infos für die Dashboard-Karte nicht lesbar: %s", exc)
                return None
            log.info("Dashboard-Karte bereit")
        return {
            "state": str(revision),
            "attributes": {
                "friendly_name": "Vorrat Karte",
                "icon": "mdi:view-dashboard-outline",
                "version": __version__,
                "warntage": self._warning_days,
                **self._addon,
            },
        }

    def _log_failure(self, message: str) -> None:
        # Nur beim ersten Fehler laut loggen, nicht jede Minute
        if not self._failing:
            log.warning(message)
        else:
            log.debug(message)
        self._failing = True
