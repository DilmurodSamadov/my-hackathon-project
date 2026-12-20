from __future__ import annotations

import os
from pathlib import Path
from typing import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

BASE_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BASE_DIR.parent
DEFAULT_DB_PATH = BASE_DIR / "assetguard.db"
UPLOAD_DIR = BASE_DIR / "uploads"
FONTS_DIR = BASE_DIR / "fonts"
DEMO_QR_DIR = PROJECT_ROOT / "data" / "demo_qr"
DATA_DIR = PROJECT_ROOT / "data"


def get_db_path() -> Path:
    env_path = os.getenv("ASSETGUARD_DB_PATH")
    if env_path:
        return Path(env_path).resolve()
    return DEFAULT_DB_PATH


def make_engine(db_path: Path | None = None):
    target = db_path or get_db_path()
    target.parent.mkdir(parents=True, exist_ok=True)
    eng = create_engine(
        f"sqlite:///{target}",
        connect_args={"check_same_thread": False, "timeout": 30},
        future=True,
    )

    @event.listens_for(eng, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.close()

    return eng


engine = make_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False, future=True)


class Base(DeclarativeBase):
    pass


def init_db(target_engine=None) -> None:
    from . import models  # noqa: F401

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    DEMO_QR_DIR.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=target_engine or engine)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
