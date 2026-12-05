"""Initialize an empty local SQLite development database from ORM metadata.

PostgreSQL remains the canonical Alembic target. This helper exists for local
SQLite development only and deliberately refuses databases with any tables.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from sqlalchemy import create_engine, inspect
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.compiler import compiles

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from app.core.config import get_settings  # noqa: E402
from app.models import Base  # noqa: E402,F401: registers every model table


@compiles(JSONB, "sqlite")
def _compile_jsonb_for_sqlite(_type, _compiler, **_kw):
    return "JSON"


def initialize_empty_sqlite(url: str) -> int:
    if not url.startswith("sqlite"):
        raise ValueError("SQLite development initializer requires a SQLite URL")
    engine = create_engine(url)
    try:
        existing = inspect(engine).get_table_names()
        if existing:
            raise RuntimeError(
                "refusing initialization: SQLite database already contains tables"
            )
        Base.metadata.create_all(engine)
        return len(inspect(engine).get_table_names())
    finally:
        engine.dispose()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", help="SQLite URL; defaults to local DATABASE_URL")
    args = parser.parse_args()
    url = args.url or get_settings().database_url
    if not url:
        parser.error("DATABASE_URL is not configured")
    count = initialize_empty_sqlite(url)
    print(f"Initialized empty SQLite development schema ({count} tables).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
