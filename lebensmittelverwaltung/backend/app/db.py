"""Datenbank-Engine, Sessions und Initialisierung (SQLite)."""

from collections.abc import Iterator

from sqlalchemy import create_engine, event, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class Base(DeclarativeBase):
    pass


# Die vier fest angelegten Lagerorte (key ist stabil, name/Icon dürfen sich ändern)
DEFAULT_LOCATIONS = [
    {"key": "kuehlschrank", "name": "Kühlschrank", "icon": "fridge", "sort_order": 1},
    {"key": "gefrierschrank", "name": "Gefrierschrank", "icon": "freezer", "sort_order": 2},
    {"key": "vorratsschrank", "name": "Vorratsschrank", "icon": "pantry", "sort_order": 3},
    {"key": "getraenkekuehlschrank", "name": "Getränkekühlschrank", "icon": "drinks", "sort_order": 4},
]


def make_engine(database_url: str) -> Engine:
    engine = create_engine(
        database_url,
        connect_args={"check_same_thread": False, "timeout": 15},
    )

    @event.listens_for(engine, "connect")
    def _sqlite_pragmas(dbapi_conn, _record):  # pragma: no cover - trivial
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")  # Fremdschlüssel erzwingen
        cur.execute("PRAGMA journal_mode=WAL")  # gleichzeitiges Lesen/Schreiben
        cur.execute("PRAGMA synchronous=NORMAL")
        cur.close()

    return engine


def make_session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def init_db(engine: Engine) -> None:
    """Legt Tabellen an (falls nicht vorhanden) und befüllt die Lagerorte."""
    from . import models  # noqa: F401  (registriert Modelle)

    Base.metadata.create_all(engine)
    factory = make_session_factory(engine)
    with factory() as session:
        existing = set(session.scalars(select(models.StorageLocation.key)))
        for loc in DEFAULT_LOCATIONS:
            if loc["key"] not in existing:
                session.add(models.StorageLocation(**loc))
        if session.get(models.Meta, "revision") is None:
            session.add(models.Meta(key="revision", value="0"))
        if session.get(models.Meta, "schema_version") is None:
            session.add(models.Meta(key="schema_version", value="1"))
        session.commit()


def session_dependency(factory: sessionmaker[Session]):
    def _get() -> Iterator[Session]:
        with factory() as session:
            yield session

    return _get
