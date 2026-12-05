import pytest
from sqlalchemy import create_engine, inspect, text

from scripts.init_sqlite_dev_db import initialize_empty_sqlite


def test_initializes_empty_sqlite_database(tmp_path):
    url = f"sqlite+pysqlite:///{tmp_path / 'empty.sqlite3'}"
    assert initialize_empty_sqlite(url) == 20
    engine = create_engine(url)
    try:
        assert len(inspect(engine).get_table_names()) == 20
    finally:
        engine.dispose()


def test_refuses_sqlite_database_with_existing_tables(tmp_path):
    path = tmp_path / "existing.sqlite3"
    engine = create_engine(f"sqlite+pysqlite:///{path}")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE keep_me (id INTEGER PRIMARY KEY)"))
        connection.execute(text("INSERT INTO keep_me VALUES (7)"))
    engine.dispose()

    with pytest.raises(RuntimeError, match="already contains tables"):
        initialize_empty_sqlite(f"sqlite+pysqlite:///{path}")

    engine = create_engine(f"sqlite+pysqlite:///{path}")
    try:
        assert inspect(engine).get_table_names() == ["keep_me"]
        assert engine.connect().execute(text("SELECT id FROM keep_me")).scalar_one() == 7
    finally:
        engine.dispose()
