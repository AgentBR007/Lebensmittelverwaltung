"""Änderungs-Revision für die Synchronisation mehrerer Geräte.

Jede schreibende Aktion erhöht einen Zähler in derselben Transaktion.
Die Geräte fragen ``GET /api/revision`` regelmäßig ab und laden nur neu,
wenn sich der Wert geändert hat.
"""

from sqlalchemy import Integer, String, cast, select, update
from sqlalchemy.orm import Session

from ..models import Meta


def get_revision(session: Session) -> int:
    value = session.scalar(select(Meta.value).where(Meta.key == "revision"))
    return int(value) if value is not None else 0


def bump_revision(session: Session) -> None:
    """Zählt atomar in SQL hoch (kein Lesen-dann-Schreiben-Rennen)."""
    session.execute(
        update(Meta)
        .where(Meta.key == "revision")
        .values(value=cast(cast(Meta.value, Integer) + 1, String))
        .execution_options(synchronize_session=False)
    )
