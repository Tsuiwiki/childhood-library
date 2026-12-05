"""Catalog detail integration tests against an isolated in-memory SQL database."""
import uuid

import pytest

sqlalchemy = pytest.importorskip("sqlalchemy")
from sqlalchemy import create_engine
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings
from app.db.session import get_engine
from app.models import Base, Work, RecordingVersion, SourceRecord, MediaAsset, PlaybackResource


@compiles(JSONB, "sqlite")
def compile_jsonb_sqlite(_type, _compiler, **_kw):
    return "JSON"


@pytest.fixture
def catalog_db(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr("app.api.v1.catalog.session_factory", lambda: factory)
    monkeypatch.setattr("app.api.v1.catalog.get_settings", lambda: Settings(_env_file=None, database_url="sqlite://", health_check_db=False, log_dir=None))
    yield factory
    Base.metadata.drop_all(engine)
    engine.dispose()


def make_work(factory):
    work_id = uuid.uuid4()
    with factory() as db:
        work = Work(work_id=work_id, slug="catalog-song", canonical_title="测试作品", work_type="song", aliases=["别名"], summary="作品介绍", publication_status="published", quality_status="suitable", research_status="reviewed", rights_status="unknown", access_method="source_link")
        db.add(work)
        from datetime import datetime, timezone
        src = SourceRecord(source_record_id=uuid.uuid4(), supports_entity_type="recording_version", supports_entity_id=uuid.uuid4(), source_type="web_page", source_title="逐曲来源", source_url="https://example.org/record", verification_status="checked", checked_by="tester", checked_at=datetime.now(timezone.utc))
        db.add(src); db.flush()
        rec_id = src.supports_entity_id
        asset_id = uuid.uuid4()
        db.add(MediaAsset(asset_id=asset_id, work_id=work_id, recording_version_id=rec_id, asset_role="recording", media_type="audio", rights_status="unknown", publication_status="draft"))
        db.add(RecordingVersion(recording_version_id=rec_id, work_id=work_id, performer_text="测试演唱者", recording_year=1980, release_year=2000, album_title="测试专辑", version_label="版本 A", version_kind="modern_cover", source_record_id=src.source_record_id, primary_asset_id=asset_id))
        db.add(PlaybackResource(resource_id=uuid.uuid4(), asset_id=asset_id, recording_version_id=rec_id, resource_type="hosted_asset", access_policy="none", review_status="pending"))
        db.commit()
    return work_id


def test_detail_lists_versions_and_source_but_withholds_unapproved_playback(client, catalog_db):
    work_id = make_work(catalog_db)
    response = client.get(f"/api/v1/catalog/{work_id}")
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["title"] == "测试作品"
    assert data["versions"][0]["performer"] == "测试演唱者"
    assert data["versions"][0]["source"]["url"] == "https://example.org/record"
    assert data["versions"][0]["publication_status"] == "draft"
    assert data["versions"][0]["playback_url"] is None


def test_catalog_search_and_category(client, catalog_db):
    make_work(catalog_db)
    response = client.get("/api/v1/catalog?q=别名&category=song")
    assert response.status_code == 200
    assert [row["title"] for row in response.json()["data"]["items"]] == ["测试作品"]


def test_catalog_withholds_playback_url_until_serving_route_exists(client, catalog_db):
    from sqlalchemy import select
    work_id = make_work(catalog_db)
    with catalog_db() as db:
        work = db.get(Work, work_id)
        work.access_method = "licensed_media"
        asset = db.scalars(select(MediaAsset).where(MediaAsset.work_id == work_id)).first()
        asset.publication_status = "published"; asset.rights_status = "verified"; asset.checksum_sha256 = "a" * 64
        resource = db.scalars(select(PlaybackResource).where(PlaybackResource.asset_id == asset.asset_id)).first()
        resource.review_status = "approved"; resource.access_policy = "licensed_media"
        db.commit()
    version = client.get(f"/api/v1/catalog/{work_id}").json()["data"]["versions"][0]
    assert version["playback_url"] is None


def test_transactional_sample_import_is_idempotent_and_not_public(client, catalog_db, tmp_path):
    from app.ingestion.sample_import import persist_import_plan
    from app.models import ExternalIdentifier, RightsRecord, MediaAsset, StorageLocation, SourceRecord, PlaybackResource
    from app.domain.publication_gate import GateInput, PendingObject, evaluate_publication_gate
    media_file = tmp_path / "local-sample.mp3"
    media_file.write_bytes(b"locally collected sample bytes")
    plan = {"valid": True, "source_manifest": "test-manifest", "records": [
        {"sample_id": "CN-C01", "title": "让我们荡起双桨", "source_url": "https://example.org/item/1",
         "source_title": "来源逐曲页面", "media_path": str(media_file), "rights_status": "pending", "generated_demonstration": False},
        {"sample_id": "CN-C22", "title": "种瓜 · 原创播放示范（非原曲）", "source_url": "https://example.org/item/2",
         "rights_status": "pending", "generated_demonstration": True},
    ]}
    with catalog_db() as db:
        first = persist_import_plan(db, plan)
        second = persist_import_plan(db, plan)
        assert first["imported"] == ["CN-C01", "CN-C22"]
        assert second["imported"] == []
        assert second["existing"] == ["CN-C01", "CN-C22"]
        rows = db.query(ExternalIdentifier).all()
        assert len(rows) == 2
        rights = db.query(RightsRecord).all()
        assert len(rights) == 3 and all(r.rights_status == "pending" for r in rights)
        assert db.query(SourceRecord).count() == 2
        asset = db.query(MediaAsset).one()
        assert asset.publication_status == "draft" and asset.rights_status == "pending"
        assert db.query(StorageLocation).one().object_key == str(media_file)
        assert db.query(PlaybackResource).count() == 0
        assert all(db.get(Work, r.work_id).publication_status == "draft" for r in rows)
        import pytest
        with pytest.raises(ValueError, match="valid"):
            persist_import_plan(db, {"valid": False, "issues": ["bad media reference"], "records": []})
        gate = evaluate_publication_gate(GateInput(quality_status="unreviewed",
            pending_objects=(PendingObject("recording", "sample", rights_verified=False),)))
        assert not gate.allowed
    assert client.get("/api/v1/catalog").json()["data"]["items"] == []
    # Public catalog lookup is deliberately withheld until review and clearance.
    assert client.get(f"/api/v1/catalog/{rows[0].work_id}").status_code == 404


def test_sample_import_unique_conflict_rolls_back_and_returns_complete_winner(catalog_db, tmp_path):
    from app.ingestion.sample_import import persist_import_plan
    from app.models import ExternalIdentifier, RightsRecord, MediaAsset, StorageLocation, SourceRecord

    media_file = tmp_path / "conflict.mp3"
    media_file.write_bytes(b"existing media")
    plan = {"valid": True, "records": [{"sample_id": "race-1", "title": "作品",
        "source_url": "https://example.org/record", "media_path": str(media_file)}]}
    with catalog_db() as db:
        winner = persist_import_plan(db, plan)
        counts = (db.query(Work).count(), db.query(RecordingVersion).count(),
                  db.query(SourceRecord).count(), db.query(RightsRecord).count(),
                  db.query(MediaAsset).count(), db.query(StorageLocation).count())
        db.commit()

        # Simulate a competing transaction committing the unique identifier
        # after our initial lookup but before our transaction commits.
        real_scalar = db.scalar
        db.scalar = lambda statement, *args, **kwargs: None
        try:
            result = persist_import_plan(db, plan)
        finally:
            db.scalar = real_scalar

        assert result["imported"] == []
        assert result["existing"] == ["race-1"]
        assert (db.query(Work).count(), db.query(RecordingVersion).count(),
                db.query(SourceRecord).count(), db.query(RightsRecord).count(),
                db.query(MediaAsset).count(), db.query(StorageLocation).count()) == counts
        assert db.query(ExternalIdentifier).count() == 1
