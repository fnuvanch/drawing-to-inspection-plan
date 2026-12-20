from collections.abc import Generator

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    pass


def _make_engine(url: str | None = None) -> Engine:
    settings = get_settings()
    database_url = url or settings.database_url
    connect_args = {}
    if database_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
    engine = create_engine(database_url, connect_args=connect_args, future=True)
    if database_url.startswith("sqlite"):

        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):  # type: ignore[no-untyped-def]
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return engine


engine = _make_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)


def configure_engine(url: str) -> None:
    """Rebuild the engine. Used by tests that point at a temporary database."""
    global engine, SessionLocal
    engine.dispose()
    engine = _make_engine(url)
    SessionLocal.configure(bind=engine)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _add_column_if_missing(table: str, column: str, ddl: str) -> None:
    inspector = inspect(engine)
    if table not in inspector.get_table_names():
        return
    existing = {item["name"] for item in inspector.get_columns(table)}
    if column in existing:
        return
    with engine.begin() as connection:
        connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {ddl}"))


def migrate_schema() -> None:
    """Add columns introduced after the original demo schema."""
    _add_column_if_missing("drawings", "page_count", "page_count INTEGER DEFAULT 1")
    _add_column_if_missing("drawings", "preview_paths", "preview_paths JSON")
    _add_column_if_missing("extracted_features", "material_condition", "material_condition VARCHAR(8)")
    _add_column_if_missing("extracted_features", "is_reference", "is_reference BOOLEAN DEFAULT 0")
    _add_column_if_missing("extracted_features", "sheet", "sheet INTEGER")
    _add_column_if_missing("extracted_features", "thread_internal", "thread_internal BOOLEAN")
    _add_column_if_missing("extracted_features", "angle_method", "angle_method VARCHAR(32)")
    _add_column_if_missing("control_plan_items", "sheet", "sheet INTEGER")
    _add_column_if_missing("control_plan_items", "is_reference", "is_reference BOOLEAN DEFAULT 0")
    _add_column_if_missing("control_plan_items", "material_condition", "material_condition VARCHAR(8)")
    _add_column_if_missing("floor_inspections", "photo_id", "photo_id INTEGER")
    _add_column_if_missing("floor_inspections", "photo_path", "photo_path VARCHAR(512)")
    _add_column_if_missing("floor_inspections", "photo_content_type", "photo_content_type VARCHAR(128)")


def init_db() -> None:
    # Imported here to avoid a circular dependency: models.py imports Base from this module.
    from app import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    migrate_schema()
