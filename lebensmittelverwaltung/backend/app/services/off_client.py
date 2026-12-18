"""Client für die Open Food Facts API v3.

Gibt immer ein ``OffResult`` zurück und wirft keine Netzwerkfehler nach oben –
Ausfälle (Timeout, 5xx, kaputtes JSON, Rate-Limit) werden als
``status="error"`` gemeldet, damit die App mit manueller Erfassung weitermachen kann.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any, Literal

import httpx

log = logging.getLogger(__name__)

OFF_FIELDS = ",".join(
    [
        "code",
        "product_name",
        "product_name_de",
        "generic_name_de",
        "brands",
        "quantity",
        "image_front_url",
        "image_front_small_url",
        "image_url",
    ]
)


@dataclass
class OffProduct:
    barcode: str
    name: str | None
    brand: str | None
    image_url: str | None
    package_size: str | None

    def to_dict(self) -> dict[str, Any]:
        return {
            "barcode": self.barcode,
            "name": self.name,
            "brand": self.brand,
            "image_url": self.image_url,
            "package_size": self.package_size,
        }


@dataclass
class OffResult:
    status: Literal["found", "not_found", "error"]
    product: OffProduct | None = None
    error: str | None = None


def _clean(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    value = value.strip()
    return value or None


def _https_or_none(url: str | None) -> str | None:
    if not url:
        return None
    if url.startswith("http://"):
        url = "https://" + url[len("http://") :]
    return url if url.startswith("https://") else None


def parse_product(barcode: str, data: dict[str, Any]) -> OffProduct:
    """Extrahiert die für uns relevanten Felder robust aus dem OFF-Produktobjekt."""
    name = _clean(data.get("product_name_de")) or _clean(data.get("product_name")) or _clean(
        data.get("generic_name_de")
    )
    brands = _clean(data.get("brands"))
    brand = brands.split(",")[0].strip() if brands else None
    image = _https_or_none(
        _clean(data.get("image_front_url"))
        or _clean(data.get("image_url"))
        or _clean(data.get("image_front_small_url"))
    )
    return OffProduct(
        barcode=barcode,
        name=name[:200] if name else None,
        brand=brand[:200] if brand else None,
        image_url=image[:500] if image else None,
        package_size=(_clean(data.get("quantity")) or None),
    )


class OpenFoodFactsClient:
    def __init__(
        self,
        base_url: str,
        user_agent: str,
        timeout: float = 6.0,
        language: str = "de",
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self._client = httpx.Client(
            base_url=base_url.rstrip("/"),
            timeout=httpx.Timeout(timeout),
            headers={"User-Agent": user_agent, "Accept": "application/json"},
            transport=transport,
            follow_redirects=True,
        )
        self._language = language

    def close(self) -> None:
        self._client.close()

    def fetch(self, barcode: str) -> OffResult:
        try:
            resp = self._client.get(
                f"/api/v3/product/{barcode}",
                params={"fields": OFF_FIELDS, "lc": self._language},
            )
        except httpx.TimeoutException:
            log.warning("OFF-Timeout für %s", barcode)
            return OffResult(status="error", error="Zeitüberschreitung bei Open Food Facts")
        except httpx.HTTPError as exc:
            log.warning("OFF nicht erreichbar für %s: %s", barcode, exc)
            return OffResult(status="error", error="Open Food Facts ist nicht erreichbar")

        if resp.status_code == 429:
            return OffResult(status="error", error="Open Food Facts: zu viele Anfragen, bitte kurz warten")
        if resp.status_code >= 500:
            return OffResult(status="error", error=f"Open Food Facts meldet Serverfehler ({resp.status_code})")

        try:
            body = resp.json()
        except ValueError:
            if resp.status_code == 404:
                return OffResult(status="not_found")
            return OffResult(status="error", error="Ungültige Antwort von Open Food Facts")

        if not isinstance(body, dict):
            return OffResult(status="error", error="Ungültige Antwort von Open Food Facts")

        status = str(body.get("status", ""))
        result_id = (body.get("result") or {}).get("id") if isinstance(body.get("result"), dict) else None
        product = body.get("product")

        if resp.status_code == 404 or result_id == "product_not_found":
            return OffResult(status="not_found")
        if status.startswith("success") and isinstance(product, dict):
            # Auch unvollständige Einträge (ohne Namen) gelten als "found":
            # Bild/Marke werden übernommen, den Namen ergänzt der Nutzer.
            return OffResult(status="found", product=parse_product(barcode, product))
        if resp.status_code >= 400:
            return OffResult(status="error", error=f"Open Food Facts antwortet mit {resp.status_code}")
        return OffResult(status="not_found")
