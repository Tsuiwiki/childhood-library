"""A09: deleting database state must never strand unrecoverable media bytes.

All byte operations use pytest's temporary directory. These tests never touch the
project's internal media directory.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

pytest.importorskip("sqlalchemy")

from app.media.local import LocalStorageAdapter  # noqa: E402
from app.media.provider import ObjectNotFound  # noqa: E402
from app.media.service import (  # noqa: E402
    MediaAssetService,
    MediaFileMissing,
    MediaPurgeBlocked,
)
from app.models.media import MediaAsset, PlaybackResource, StorageLocation  # noqa: E402
from app.models.support import AuditLog  # noqa: E402
from app.models.version import RecordingVersion, ScoreEdition  # noqa: E402

NOW = datetime(2026, 11, 29, 4, 0, tzinfo=timezone.utc)
OBJECT_KEY = "unit-tests/a09/asset.bin"
PAYLOAD = b"temporary-a09-test-payload"


class FakeRows:
    def __init__(self, rows):
        self.rows = rows

    def all(self):
        return list(self.rows)


class FakeSession:
    """Small transactional double with rollback snapshots, not a real database."""

    def __init__(self, asset: MediaAsset, location: StorageLocation):
        self.asset = asset
        self.location = location
        self.audit_logs: list[AuditLog] = []
        self.pending: list[object] = []
        self.hard_deleted = False
        self.delete_requested = False
        self.fail_next_commit = False
        self.fail_audit_actions: set[str] = set()
        self.rollback_count = 0
        self.queries: list[object] = []
        self.references: dict[type, list[object]] = {}
        self.backup_checks = 0
        self._snapshot()

    def _snapshot(self) -> None:
        self._values = {
            name: getattr(self.asset, name)
            for name in (
                "deleted_at",
                "purge_after",
                "purge_attempts",
                "last_purge_error",
            )
        }

    def get(self, model, asset_id):
        assert model is MediaAsset
        if self.hard_deleted or asset_id != self.asset.asset_id:
            return None
        return self.asset

    def scalar(self, query):
        descriptions = query.column_descriptions
        if len(descriptions) != 1:
            raise AssertionError("unexpected scalar query")
        model = descriptions[0]["entity"]
        if model is StorageLocation:
            return self.location
        if model is AuditLog:
            return next(
                (entry for entry in self.audit_logs if entry.action == "purge"), None
            )
        rows = self.references.get(model, [])
        return rows[0] if rows else None

    def scalars(self, query):
        self.queries.append(query)
        return FakeRows([] if self.hard_deleted else [self.asset])

    def add(self, value) -> None:
        if isinstance(value, AuditLog) and value.action in self.fail_audit_actions:
            raise RuntimeError("injected audit insert failure")
        self.pending.append(value)

    def delete(self, value) -> None:
        assert value is self.asset
        self.delete_requested = True

    def commit(self) -> None:
        if self.fail_next_commit:
            self.fail_next_commit = False
            raise RuntimeError("injected database commit failure")
        if self.delete_requested:
            self.hard_deleted = True
        self.audit_logs.extend(value for value in self.pending if isinstance(value, AuditLog))
        self.pending.clear()
        self.delete_requested = False
        self._snapshot()

    def rollback(self) -> None:
        for name, value in self._values.items():
            setattr(self.asset, name, value)
        self.pending.clear()
        self.delete_requested = False
        self.rollback_count += 1


class FlakyDeleteProvider:
    name = "local"

    def __init__(self, delegate: LocalStorageAdapter):
        self.delegate = delegate
        self.delete_calls = 0
        self.failures_remaining = 0

    def delete(self, object_key: str) -> bool:
        self.delete_calls += 1
        if self.failures_remaining:
            self.failures_remaining -= 1
            raise OSError("injected storage outage")
        return self.delegate.delete(object_key)

    def stat(self, object_key: str):
        return self.delegate.stat(object_key)

    def get(self, object_key: str):
        return self.delegate.get(object_key)


@pytest.fixture
def media(tmp_path: Path):
    provider = LocalStorageAdapter(tmp_path / "store")
    source = tmp_path / "source.bin"
    source.write_bytes(PAYLOAD)
    provider.put(OBJECT_KEY, source)
    asset = MediaAsset(
        asset_id=uuid.uuid4(),
        asset_role="recording",
        media_type="other",
        mime_type="application/octet-stream",
        file_extension=".bin",
        file_size_bytes=len(PAYLOAD),
        checksum_sha256="a" * 64,
        rights_status="unknown",
        publication_status="draft",
        metadata_={},
    )
    location = StorageLocation(
        asset_id=asset.asset_id,
        provider="local",
        object_key=OBJECT_KEY,
        is_primary=True,
        byte_size=len(PAYLOAD),
        checksum_sha256="a" * 64,
    )
    session = FakeSession(asset, location)
    backup = tmp_path / "independent-backup" / OBJECT_KEY
    backup.parent.mkdir(parents=True)
    backup.write_bytes(PAYLOAD)

    def verify_independent_backup(verified_asset, verified_location):
        session.backup_checks += 1
        return (
            verified_asset is asset
            and verified_location is location
            and verified_location.object_key == OBJECT_KEY
            and backup.is_file()
            and backup.read_bytes() == PAYLOAD
        )

    service = MediaAssetService(
        provider,
        session,
        actor="a09-test",
        clock=lambda: NOW,
        retention_period=timedelta(days=30),
        backup_verifier=verify_independent_backup,
    )
    return service, session, asset, provider


def test_soft_delete_commit_failure_keeps_bytes_and_database_row(media):
    service, session, asset, provider = media
    session.fail_next_commit = True

    with pytest.raises(RuntimeError, match="commit failure"):
        service.delete(asset.asset_id)

    with provider.get(OBJECT_KEY) as handle:
        assert handle.read() == PAYLOAD
    assert session.hard_deleted is False
    assert session.rollback_count == 1
    assert asset.deleted_at is None


def test_soft_delete_audit_failure_keeps_bytes_and_database_row(media):
    service, session, asset, provider = media
    session.fail_audit_actions.add("soft_delete")

    with pytest.raises(RuntimeError, match="audit insert failure"):
        service.delete(asset.asset_id)

    with provider.get(OBJECT_KEY) as handle:
        assert handle.read() == PAYLOAD
    assert session.hard_deleted is False
    assert session.rollback_count == 1
    assert asset.deleted_at is None


def test_soft_delete_preserves_bytes_and_can_be_restored(media):
    service, session, asset, provider = media

    result = service.delete(asset.asset_id)

    assert result["soft_deleted"] is True
    assert result["object_removed"] is False
    assert session.hard_deleted is False
    assert asset.deleted_at == NOW
    assert asset.purge_after == NOW + timedelta(days=30)
    with provider.get(OBJECT_KEY) as handle:
        assert handle.read() == PAYLOAD
    assert [entry.action for entry in session.audit_logs] == ["soft_delete"]

    restored = service.restore(asset.asset_id)
    assert restored["restored"] is True
    assert asset.deleted_at is None
    assert asset.purge_after is None
    assert [entry.action for entry in session.audit_logs] == ["soft_delete", "restore"]


def test_repeated_soft_delete_and_restore_are_idempotent(media):
    service, session, asset, provider = media

    first = service.delete(asset.asset_id)
    second = service.delete(asset.asset_id)

    assert first["already_deleted"] is False
    assert second["already_deleted"] is True
    assert second["purge_after"] == first["purge_after"]
    assert [entry.action for entry in session.audit_logs] == ["soft_delete"]

    assert service.restore(asset.asset_id)["restored"] is True
    repeated = service.restore(asset.asset_id)
    assert repeated == {"asset_id": str(asset.asset_id), "restored": False, "already_active": True}
    assert [entry.action for entry in session.audit_logs] == ["soft_delete", "restore"]
    with provider.get(OBJECT_KEY) as handle:
        assert handle.read() == PAYLOAD


def test_restore_refuses_to_make_a_missing_object_visible(media):
    service, session, asset, provider = media
    service.delete(asset.asset_id)
    provider.delete(OBJECT_KEY)

    with pytest.raises(MediaFileMissing):
        service.restore(asset.asset_id)

    assert asset.deleted_at == NOW


def test_purge_before_retention_deadline_does_not_touch_bytes(media):
    service, session, asset, provider = media
    service.delete(asset.asset_id)

    with pytest.raises(ValueError, match="not due"):
        service.purge(asset.asset_id, now=NOW + timedelta(days=29))

    with provider.get(OBJECT_KEY) as handle:
        assert handle.read() == PAYLOAD
    assert session.hard_deleted is False


@pytest.mark.parametrize(
    "model,expected_reference",
    [
        (PlaybackResource, "playback_resources"),
        (MediaAsset, "derived media_assets"),
        (RecordingVersion, "recording_versions"),
        (ScoreEdition, "score_editions"),
    ],
)
def test_purge_blocks_every_live_asset_reference(
    media, model, expected_reference
):
    service, session, asset, provider = media
    session.references[model] = [object()]
    service.delete(asset.asset_id, purge_after=NOW)

    with pytest.raises(MediaPurgeBlocked, match=expected_reference):
        service.purge(asset.asset_id, now=NOW)

    assert session.hard_deleted is False
    assert session.backup_checks == 0
    assert asset.purge_attempts == 1
    assert expected_reference in asset.last_purge_error
    assert session.audit_logs[-1].action == "purge_failed"
    with provider.get(OBJECT_KEY) as handle:
        assert handle.read() == PAYLOAD


def test_purge_requires_an_explicit_independent_backup_verifier(media):
    service, session, asset, provider = media
    service.backup_verifier = None
    service.delete(asset.asset_id, purge_after=NOW)

    with pytest.raises(MediaPurgeBlocked, match="backup verifier"):
        service.purge(asset.asset_id, now=NOW)

    assert session.hard_deleted is False
    assert session.backup_checks == 0
    with provider.get(OBJECT_KEY) as handle:
        assert handle.read() == PAYLOAD


def test_purge_blocks_when_independent_backup_verification_fails(media):
    service, session, asset, provider = media
    service.backup_verifier = lambda _asset, _location: False
    service.delete(asset.asset_id, purge_after=NOW)

    with pytest.raises(MediaPurgeBlocked, match="backup verification failed"):
        service.purge(asset.asset_id, now=NOW)

    assert session.hard_deleted is False
    with provider.get(OBJECT_KEY) as handle:
        assert handle.read() == PAYLOAD


def test_purge_blocks_when_backup_verifier_raises(media):
    service, session, asset, provider = media

    def unavailable_backup(_asset, _location):
        raise OSError("independent backup unavailable")

    service.backup_verifier = unavailable_backup
    service.delete(asset.asset_id, purge_after=NOW)

    with pytest.raises(MediaPurgeBlocked, match="backup unavailable"):
        service.purge(asset.asset_id, now=NOW)

    assert session.hard_deleted is False
    assert "backup unavailable" in asset.last_purge_error
    with provider.get(OBJECT_KEY) as handle:
        assert handle.read() == PAYLOAD


def test_purge_without_storage_location_fails_closed(media):
    service, session, asset, provider = media
    session.location = None
    service.delete(asset.asset_id, purge_after=NOW)

    with pytest.raises(MediaPurgeBlocked, match="storage location"):
        service.purge(asset.asset_id, now=NOW)

    assert session.hard_deleted is False
    assert session.backup_checks == 0
    with provider.get(OBJECT_KEY) as handle:
        assert handle.read() == PAYLOAD


def test_purge_provider_failure_is_recorded_and_retried(media):
    service, session, asset, provider = media
    flaky = FlakyDeleteProvider(provider)
    service.provider = flaky
    service.delete(asset.asset_id, purge_after=NOW)
    flaky.failures_remaining = 1

    with pytest.raises(OSError, match="storage outage"):
        service.purge(asset.asset_id, now=NOW)

    assert session.hard_deleted is False
    assert asset.purge_attempts == 1
    assert "storage outage" in asset.last_purge_error
    with provider.get(OBJECT_KEY) as handle:
        assert handle.read() == PAYLOAD

    result = service.purge(asset.asset_id, now=NOW)
    assert result["purged"] is True
    assert result["object_removed"] is True
    assert session.hard_deleted is True
    assert flaky.delete_calls == 2
    with pytest.raises(ObjectNotFound):
        provider.get(OBJECT_KEY)


def test_purge_database_failure_leaves_retryable_soft_deleted_row(media):
    service, session, asset, provider = media
    service.delete(asset.asset_id, purge_after=NOW)
    session.fail_next_commit = True

    with pytest.raises(RuntimeError, match="commit failure"):
        service.purge(asset.asset_id, now=NOW)

    # The byte deletion already happened, but the row remains quarantined. A retry
    # treats an absent object as idempotent success and finalizes the DB cleanup.
    assert session.hard_deleted is False
    assert asset.deleted_at == NOW
    with pytest.raises(ObjectNotFound):
        provider.get(OBJECT_KEY)
    with pytest.raises(MediaFileMissing):
        service.restore(asset.asset_id)

    result = service.purge(asset.asset_id, now=NOW)
    assert result["object_removed"] is False
    assert result["purged"] is True
    assert session.hard_deleted is True


def test_repeated_purge_uses_committed_audit_for_idempotent_result(media):
    service, session, asset, provider = media
    service.delete(asset.asset_id, purge_after=NOW)

    first = service.purge(asset.asset_id, now=NOW)
    second = service.purge(asset.asset_id, now=NOW)

    assert first["purged"] is True
    assert first["already_purged"] is False
    assert second == {
        "asset_id": str(asset.asset_id),
        "deleted": True,
        "purged": True,
        "already_purged": True,
        "object_removed": False,
    }
    assert [entry.action for entry in session.audit_logs].count("purge") == 1
    with pytest.raises(ObjectNotFound):
        provider.get(OBJECT_KEY)


def test_purge_unknown_asset_does_not_fabricate_an_idempotent_success(media):
    service, _session, _asset, _provider = media

    with pytest.raises(KeyError):
        service.purge(uuid.uuid4(), now=NOW)


def test_purge_audit_failure_does_not_report_success(media):
    service, session, asset, provider = media
    service.delete(asset.asset_id, purge_after=NOW)
    session.fail_audit_actions.add("purge")

    with pytest.raises(RuntimeError, match="audit insert failure"):
        service.purge(asset.asset_id, now=NOW)

    assert session.hard_deleted is False
    assert session.rollback_count == 1
    assert asset.deleted_at == NOW


def test_normal_list_query_excludes_soft_deleted_assets(media):
    service, session, _asset, _provider = media

    service.list_assets()

    query = str(session.queries[-1])
    assert "media_assets.deleted_at IS NULL" in query


def test_cleanup_worker_selects_due_rows_and_purges(media):
    service, session, asset, provider = media
    service.delete(asset.asset_id, purge_after=NOW)

    results = service.purge_due()

    assert results[0]["purged"] is True
    assert session.hard_deleted is True
    query = str(session.queries[-1])
    assert "media_assets.deleted_at IS NOT NULL" in query
    assert "media_assets.purge_after <=" in query
    with pytest.raises(ObjectNotFound):
        provider.get(OBJECT_KEY)