"""Read-only public work catalog and detail endpoints."""
from uuid import UUID

from fastapi import APIRouter, Query
from sqlalchemy import select

from app.core.config import get_settings
from app.core.errors import AppError, ErrorCode
from app.core.responses import ok
from app.db.session import session_factory
from app.models.work import Work
from app.models.version import RecordingVersion
from app.models.source import SourceRecord
from app.models.rights import RightsRecord
from app.models.media import MediaAsset, PlaybackResource
from app.models.enums import PublicationStatus
from app.domain.publication_gate import (
    GateInput, PendingObject, PlaybackCandidate, ReviewCandidate,
    evaluate_publication_gate, rights_clearance_is_valid,
)
from app.models.review import EditorialReview
from app.models.support import AuditLog

router = APIRouter(prefix="/catalog", tags=["catalog"])


def _detail(session, work: Work) -> dict:
    recordings = session.scalars(select(RecordingVersion).where(RecordingVersion.work_id == work.work_id)).all()
    versions = []
    for recording in recordings:
        source = session.get(SourceRecord, recording.source_record_id) if recording.source_record_id else None
        asset = session.get(MediaAsset, recording.primary_asset_id) if recording.primary_asset_id else None
        rights = session.get(RightsRecord, asset.rights_record_id) if asset and asset.rights_record_id else None
        playback = session.scalars(select(PlaybackResource).where(PlaybackResource.recording_version_id == recording.recording_version_id)).first()
        asset_rights = session.get(RightsRecord, asset.rights_record_id) if asset and asset.rights_record_id else None
        resource_rights = session.get(RightsRecord, playback.rights_record_id) if playback and playback.rights_record_id else None
        work_rights = session.scalars(select(RightsRecord).where(
            RightsRecord.subject_type == "work", RightsRecord.subject_id == work.work_id
        )).all()
        recording_rights = session.scalars(select(RightsRecord).where(
            RightsRecord.subject_type == "recording_version", RightsRecord.subject_id == recording.recording_version_id
        )).all()
        reviews = session.scalars(select(EditorialReview).where(
            EditorialReview.reviewed_recording_version_id == recording.recording_version_id
        )).all()
        audit_present = session.scalars(select(AuditLog).where(
            AuditLog.entity_type == "recording_version", AuditLog.entity_id == recording.recording_version_id
        )).first() is not None
        today = __import__("datetime").date.today()
        def clear(record, subject_type, subject_id):
            return bool(record and record.subject_type == subject_type and record.subject_id == subject_id
                        and rights_clearance_is_valid(record.rights_status, record.valid_until, today)
                        and "play" in (record.permitted_uses or []))
        asset_clear = clear(asset_rights, "media_asset", asset.asset_id) if asset else False
        resource_clear = clear(resource_rights, "media_asset", asset.asset_id) if asset else False
        work_clear = any(clear(r, "work", work.work_id) for r in work_rights)
        recording_clear = any(clear(r, "recording_version", recording.recording_version_id) for r in recording_rights)
        gate = evaluate_publication_gate(GateInput(
            quality_status=work.quality_status,
            pending_objects=(PendingObject("work", str(work.work_id), work_clear),
                             PendingObject("recording_version", str(recording.recording_version_id), recording_clear),
                             PendingObject("media_asset", str(asset.asset_id) if asset else "missing", asset_clear)),
            playback_resources=(PlaybackCandidate(str(playback.resource_id), playback.review_status,
                playback.embed_allowed, playback.embed_enabled),) if playback else (),
            editorial_reviews=tuple(ReviewCandidate(str(r.review_id), r.conclusion, r.is_binding and not r.is_ai_suggestion) for r in reviews),
            audit_log_present=audit_present,
        ))
        # No protected recording-serving route/storage adapter exists yet. Keep
        # the public catalog honest and withhold all playback URLs until one does.
        approved = bool(gate.allowed and asset and playback and
                        asset.publication_status == PublicationStatus.PUBLISHED.value and
                        work.publication_status == PublicationStatus.PUBLISHED.value and
                        asset.recording_version_id == recording.recording_version_id and
                        playback.asset_id == asset.asset_id and
                        playback.recording_version_id == recording.recording_version_id)
        versions.append({
            "id": str(recording.recording_version_id), "performer": recording.performer_text,
            "ensemble": recording.ensemble_text, "recording_year": recording.recording_year,
            "release_year": recording.release_year, "album": recording.album_title,
            "label": recording.label, "version_label": recording.version_label,
            "version_kind": recording.version_kind,
            "source": ({"title": source.source_title, "publisher": source.publisher, "url": source.source_url, "verification_status": source.verification_status} if source else None),
            "rights": ({"status": rights.rights_status, "holder": rights.rights_holder, "license": rights.license_name, "evidence_url": rights.evidence_url} if rights else {"status": asset.rights_status if asset else "unknown"}),
            "publication_status": asset.publication_status if asset else "draft",
            "playback_url": None,
        })
    return {"id": str(work.work_id), "slug": work.slug, "title": work.canonical_title, "aliases": work.aliases,
            "category": work.work_type, "pillar": work.pillar, "language": work.language,
            "region": work.region, "summary": work.summary, "historical_context": work.historical_context,
            "publication_status": work.publication_status, "research_status": work.research_status,
            "rights_status": work.rights_status, "quality_status": work.quality_status,
            "access_method": work.access_method, "versions": versions}


@router.get("")
def list_works(q: str | None = Query(None, max_length=200), category: str | None = Query(None, max_length=32), limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0)):
    settings = get_settings()
    if not settings.database_url:
        raise AppError(ErrorCode.NOT_READY, message="数据库未配置")
    with session_factory()() as session:
        stmt = select(Work).where(Work.publication_status == PublicationStatus.PUBLISHED.value)
        if category:
            stmt = stmt.where(Work.work_type == category)
        works = session.scalars(stmt.order_by(Work.canonical_title)).all()
        if q and q.strip():
            needle = q.strip().casefold()
            works = [w for w in works if any(needle in str(value or "").casefold() for value in [w.canonical_title, w.summary, *(w.aliases or [])])]
        works = works[offset : offset + limit]
        return ok({"items": [{"id": str(w.work_id), "slug": w.slug, "title": w.canonical_title, "aliases": w.aliases, "category": w.work_type, "summary": w.summary} for w in works], "limit": limit, "offset": offset})


@router.get("/{work_id}")
def get_work(work_id: UUID):
    settings = get_settings()
    if not settings.database_url:
        raise AppError(ErrorCode.NOT_READY, message="数据库未配置")
    with session_factory()() as session:
        work = session.get(Work, work_id)
        if not work or work.publication_status != PublicationStatus.PUBLISHED.value:
            raise AppError(ErrorCode.NOT_FOUND, message="作品不存在")
        return ok(_detail(session, work))
