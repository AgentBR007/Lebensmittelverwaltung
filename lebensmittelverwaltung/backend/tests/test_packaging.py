"""Schutz vor Paketfehlern: Das Add-on-Image muss den ganzen App-Code enthalten."""

from fnmatch import fnmatch
from pathlib import Path

ADDON = Path(__file__).resolve().parents[2]  # Ordner lebensmittelverwaltung/


def _ignored(rel: str, patterns: list[str]) -> bool:
    parts = rel.split("/")
    for pat in patterns:
        if pat.startswith("**/"):
            # trifft jeden Pfadteil mit diesem Namen
            if any(fnmatch(p, pat[3:]) for p in parts):
                return True
        elif rel == pat or rel.startswith(pat.rstrip("/") + "/"):
            return True
    return False


def test_dockerignore_keeps_all_app_code():
    patterns = [
        line.strip()
        for line in (ADDON / ".dockerignore").read_text().splitlines()
        if line.strip() and not line.startswith("#")
    ]
    app_files = [
        p.relative_to(ADDON).as_posix()
        for p in [*(ADDON / "backend" / "app").rglob("*.py"), *(ADDON / "backend" / "app").rglob("*.js")]
        if "__pycache__" not in p.parts
    ]
    assert app_files, "keine App-Dateien gefunden"
    dropped = [f for f in app_files if _ignored(f, patterns)]
    assert dropped == [], f"Diese Dateien fehlen im Add-on-Image: {dropped}"
