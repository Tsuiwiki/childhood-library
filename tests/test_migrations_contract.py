"""Static contract for the T-06 initial Alembic migration (no DB needed)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def migration_files():
    return sorted(
        path
        for path in (ROOT / "migrations" / "versions").glob("*.py")
        if path.name != "__init__.py"
    )


def test_alembic_layout():
    for relative in (
        "alembic.ini",
        "migrations/env.py",
        "migrations/script.py.mako",
    ):
        assert (ROOT / relative).is_file(), relative
    ini = (ROOT / "alembic.ini").read_text(encoding="utf-8")
    assert "script_location = migrations" in ini
    # Credentials must never live in alembic.ini.
    assert "postgresql+psycopg://" not in ini
    env = (ROOT / "migrations" / "env.py").read_text(encoding="utf-8")
    assert "target_metadata" in env
    assert "DATABASE_URL" in env


def test_migration_chain_and_initial_symmetric_downgrade():
    files = migration_files()
    assert len(files) == 2, files
    initial = [path for path in files if path.name.startswith("8d6b729f5152_")]
    assert len(initial) == 1
    text = initial[0].read_text(encoding="utf-8")
    assert "down_revision: Union[str, None] = None" in text
    assert "def upgrade() -> None:" in text
    assert "def downgrade() -> None:" in text
    assert text.count("op.create_table(") == 20
    assert text.count("op.drop_table(") == 20
    assert "postgresql_nulls_not_distinct=True" in text
    assert "postgresql_where=sa.text('is_primary')" in text


def test_downgrade_drops_dependents_before_parents():
    initial = next(path for path in migration_files() if path.name.startswith("8d6b729f5152_"))
    text = initial.read_text(encoding="utf-8")
    downgrade = text.split("def downgrade() -> None:", 1)[1]
    order = {}
    for name in ("playback_resources", "media_assets", "works", "import_batches"):
        order[name] = downgrade.find("op.drop_table('%s')" % name)
        assert order[name] >= 0, name
    assert order["playback_resources"] < order["media_assets"]
    assert order["media_assets"] < order["works"]
    assert order["works"] < order["import_batches"]


def test_migration_contains_no_credentials():
    for path in migration_files():
        text = path.read_text(encoding="utf-8")
        for marker in ("change-me", "POSTGRES_PASSWORD", "BEGIN PRIVATE KEY"):
            assert marker not in text


def test_a09_migration_is_additive_and_reversible():
    path = next(path for path in migration_files() if path.name.startswith("b7f2a9c4d601_"))
    text = path.read_text(encoding="utf-8")
    assert 'down_revision: Union[str, None] = "8d6b729f5152"' in text
    for column in ("deleted_at", "purge_after", "purge_attempts", "last_purge_error"):
        assert '"%s"' % column in text
    assert "op.create_index(" in text
    assert "op.drop_index(" in text
    assert "op.add_column(" in text
    assert "op.drop_column(" in text
    assert "UPDATE media_assets" not in text
    assert "object_key" not in text
