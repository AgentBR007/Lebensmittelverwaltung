"""Packungsinhalt: wie viel steckt in einer Flasche/Packung (in der Einheit des Produkts)?

Beispiele: "700 ml" → 700 (Einheit ml), "0,7 l" → 700 (ml) oder 0,7 (l), "70 cl" → 700 (ml).
Mehrfachpackungen ("6 x 0,33 l") werden bewusst nicht gedeutet."""

from __future__ import annotations

import re

MEASURED_UNITS = {"ml", "l", "g", "kg"}

# Faktor in die Basiseinheit (ml bzw. g)
_FACTORS = {
    "ml": ("ml", 1.0),
    "cl": ("ml", 10.0),
    "dl": ("ml", 100.0),
    "l": ("ml", 1000.0),
    "ltr": ("ml", 1000.0),
    "liter": ("ml", 1000.0),
    "g": ("g", 1.0),
    "gr": ("g", 1.0),
    "kg": ("g", 1000.0),
}
_BASE_OF_UNIT = {"ml": ("ml", 1.0), "l": ("ml", 1000.0), "g": ("g", 1.0), "kg": ("g", 1000.0)}

_PATTERN = re.compile(r"^\s*(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)\.?\s*$")


def parse_package_amount(text: str | None, unit: str) -> float | None:
    """Liest den Inhalt aus der Packungsgröße und rechnet ihn in die Einheit des Produkts um."""
    if not text or unit not in MEASURED_UNITS:
        return None
    m = _PATTERN.match(text.replace("\u00a0", " "))
    if not m:
        return None
    number = float(m.group(1).replace(",", "."))
    found = _FACTORS.get(m.group(2).lower())
    if found is None or number <= 0:
        return None
    base, factor = found
    target_base, target_factor = _BASE_OF_UNIT[unit]
    if base != target_base:
        return None  # z. B. "500 g" bei Einheit ml
    return round(number * factor / target_factor, 4)
