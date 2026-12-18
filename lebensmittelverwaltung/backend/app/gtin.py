"""Prüfung von EAN/GTIN-Barcodes (EAN-8, UPC-A, EAN-13, GTIN-14)."""

VALID_LENGTHS = (8, 12, 13, 14)


def normalize_barcode(raw: str) -> str:
    """Entfernt Leerzeichen und Bindestriche."""
    return "".join(ch for ch in raw.strip() if ch not in " -")


def gtin_checksum_ok(code: str) -> bool:
    """Prüft die Modulo-10-Prüfziffer nach GS1."""
    if not code.isdigit() or len(code) not in VALID_LENGTHS:
        return False
    digits = [int(c) for c in code]
    check = digits.pop()
    total = 0
    # Von rechts nach links: Gewichtung 3, 1, 3, 1, ...
    for i, d in enumerate(reversed(digits)):
        total += d * (3 if i % 2 == 0 else 1)
    return (10 - total % 10) % 10 == check


def is_valid_barcode(raw: str) -> bool:
    return gtin_checksum_ok(normalize_barcode(raw))
