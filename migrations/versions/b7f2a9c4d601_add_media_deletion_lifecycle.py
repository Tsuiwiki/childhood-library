"""add recoverable media deletion lifecycle (A09)

Revision ID: b7f2a9c4d601
Revises: 8d6b729f5152
Create Date: 2026-11-29 04:55:00

Additive only: existing media rows and object keys are not rewritten or moved.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "b7f2a9c4d601"
down_revision: Union[str, None] = "8d6b729f5152"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("media_assets", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("media_assets", sa.Column("purge_after", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "media_assets",
        sa.Column("purge_attempts", sa.Integer(), server_default=sa.text("0"), nullable=False),
    )
    op.add_column("media_assets", sa.Column("last_purge_error", sa.Text(), nullable=True))
    op.create_check_constraint(
        op.f("ck_media_assets_deletion_schedule"),
        "media_assets",
        "(deleted_at IS NULL AND purge_after IS NULL) OR "
        "(deleted_at IS NOT NULL AND purge_after IS NOT NULL)",
    )
    op.create_check_constraint(
        op.f("ck_media_assets_purge_attempts_nonnegative"),
        "media_assets",
        "purge_attempts >= 0",
    )
    op.create_index(
        "ix_media_assets_purge_due",
        "media_assets",
        ["purge_after"],
        unique=False,
        postgresql_where=sa.text("deleted_at IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index("ix_media_assets_purge_due", table_name="media_assets")
    op.drop_constraint(op.f("ck_media_assets_purge_attempts_nonnegative"), "media_assets", type_="check")
    op.drop_constraint(op.f("ck_media_assets_deletion_schedule"), "media_assets", type_="check")
    op.drop_column("media_assets", "last_purge_error")
    op.drop_column("media_assets", "purge_attempts")
    op.drop_column("media_assets", "purge_after")
    op.drop_column("media_assets", "deleted_at")
