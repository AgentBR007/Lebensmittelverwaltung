"""Datenbank-Engine, Sessions und Initialisierung (SQLite)."""

import logging
from collections.abc import Iterator

from sqlalchemy import create_engine, event, inspect, select, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class Base(DeclarativeBase):
    pass


# Lagerorte für den allerersten Start (key ist ein stabiler interner Name)
DEFAULT_LOCATIONS = [
    {"key": "kuehlschrank", "name": "Kühlschrank", "icon": "fridge", "color": "petrol", "sort_order": 1},
    {"key": "gefrierschrank", "name": "Gefrierschrank", "icon": "freezer", "color": "blau", "sort_order": 2},
    {"key": "vorratsschrank", "name": "Vorratsschrank", "icon": "pantry", "color": "ocker", "sort_order": 3},
    {"key": "getraenkekuehlschrank", "name": "Getränkekühlschrank", "icon": "drinks", "color": "gruen", "sort_order": 4},
]
DEFAULT_COLORS = {loc["key"]: loc["color"] for loc in DEFAULT_LOCATIONS}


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
    _migrate(engine)
    factory = make_session_factory(engine)
    with factory() as session:
        # Standardorte nur beim allerersten Start anlegen – gelöschte Orte
        # sollen nach einem Neustart nicht wiederkommen
        if session.get(models.Meta, "locations_seeded") is None:
            if session.scalar(select(models.StorageLocation.id).limit(1)) is None:
                for loc in DEFAULT_LOCATIONS:
                    session.add(models.StorageLocation(**loc))
            session.add(models.Meta(key="locations_seeded", value="1"))
        if session.get(models.Meta, "revision") is None:
            session.add(models.Meta(key="revision", value="0"))
        # Einmalig: Flaschen-/Packungsinhalt aus der vorhandenen Packungsgröße übernehmen
        if session.get(models.Meta, "package_amounts_filled") is None:
            from .packages import parse_package_amount

            for product in session.scalars(select(models.Product).where(models.Product.package_amount.is_(None))):
                product.package_amount = parse_package_amount(product.package_size, product.unit)
            session.add(models.Meta(key="package_amounts_filled", value="1"))
        version = session.get(models.Meta, "schema_version")
        if version is None:
            session.add(models.Meta(key="schema_version", value=str(SCHEMA_VERSION)))
        else:
            version.value = str(SCHEMA_VERSION)
        session.commit()
    _seed_recipes(factory)


def _seed_recipes(factory: sessionmaker[Session]) -> None:
    """Standardrezepte einmalig anlegen (gelöschte kommen nicht wieder).
    Ein Fehler hier darf den Start der App nie verhindern."""
    from . import models

    with factory() as session:
        if session.get(models.Meta, "recipes_seeded") is not None:
            return
        try:
            from .services.recipes import seed_standard_recipes

            seed_standard_recipes(session)
            session.add(models.Meta(key="recipes_seeded", value="1"))
            session.commit()
        except Exception:  # noqa: BLE001
            session.rollback()
            logging.getLogger(__name__).exception("Standardrezepte konnten nicht angelegt werden")


SCHEMA_VERSION = 5

# Spalten, die nach der ersten Version dazugekommen sind: (Tabelle, Spalte, SQL-Typ)
_ADDED_COLUMNS = [
    ("products", "min_stock", "REAL"),
    ("storage_locations", "color", "VARCHAR(30) NOT NULL DEFAULT 'grau'"),
    ("products", "sorte", "VARCHAR(80)"),
    ("products", "package_amount", "REAL"),
]


def _migrate(engine: Engine) -> None:
    """Ergänzt fehlende Spalten in einer bestehenden Datenbank (Daten bleiben erhalten)."""
    insp = inspect(engine)
    with engine.begin() as conn:
        for table, column, sql_type in _ADDED_COLUMNS:
            existing = {c["name"] for c in insp.get_columns(table)}
            if column not in existing:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {sql_type}"))
                if (table, column) == ("storage_locations", "color"):
                    # bestehende Standardorte behalten ihre bisherige Farbe
                    for key, color in DEFAULT_COLORS.items():
                        conn.execute(
                            text("UPDATE storage_locations SET color = :c WHERE key = :k"), {"c": color, "k": key}
                        )


def session_dependency(factory: sessionmaker[Session]):
    def _get() -> Iterator[Session]:
        with factory() as session:
            yield session

    return _get
