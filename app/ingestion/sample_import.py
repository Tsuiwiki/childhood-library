"""Validate the prototype audio manifest before creating catalog records.

This deliberately produces a reviewable import plan rather than copying media.
Prototype configuration is evidence for discovery, not a rights or publication
decision.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any
from urllib.parse import urlparse
import re
import uuid
import hashlib
import mimetypes

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models import (
    AuditLog,
    ExternalIdentifier,
    ImportBatch,
    MediaAsset,
    RecordingVersion,
    RightsRecord,
    SourceRecord,
    Work,
)


def build_import_plan(manifest: str | Path, media_root: str | Path, *, sample_ids: set[str] | None = None) -> dict[str, Any]:
    """Return normalized records and blocking issues; never mutate source files."""
    path = Path(manifest)
    entries = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(entries, list):
        raise ValueError("sample manifest must be a JSON list")
    root = Path(media_root).resolve()
    seen: set[str] = set()
    records = []
    issues = []
    for item in entries:
        sid = str(item.get("id", ""))
        if sample_ids is not None and sid not in sample_ids:
            continue
        if not sid or sid in seen:
            issues.append(f"{sid or '<missing id>'}: missing or duplicate id")
            continue
        seen.add(sid)
        source = item.get("sourcePage")
        if not source or urlparse(str(source)).scheme not in {"http", "https"}:
            issues.append(f"{sid}: source URL missing or invalid")
        kind = item.get("sampleType")
        if kind not in {"internal", "open", "generated"}:
            issues.append(f"{sid}: unknown sampleType; marked for verification")
        file_name = item.get("file")
        file_path = (root / str(file_name)).resolve() if file_name else None
        if file_path and root not in file_path.parents:
            issues.append(f"{sid}: media path escapes media root")
        elif file_path and not file_path.is_file():
            issues.append(f"{sid}: referenced media file is missing")
        generated = kind == "generated"
        records.append({
            "sample_id": sid,
            "title": item.get("workTitle"),
            "source_title": item.get("sourceTitle"),
            "sample_type": kind,
            "license_note": item.get("licenseNote") or item.get("license"),
            "file_name": file_name,
            "recording_kind": "other" if generated else "modern_cover",
            "source_url": source,
            "media_path": str(file_path) if file_path and file_path.is_file() else None,
            "rights_status": "pending" if item.get("license") else "unknown",
            "source_verification_status": "unchecked" if source else "unchecked",
            "generated_demonstration": generated,
            "publication_status": "draft",
            "playback_eligible": False,
        })
    return {"source_manifest": str(path), "count": len(records), "records": records,
            "issues": issues, "valid": not issues}


def persist_import_plan(session, plan: dict[str, Any], *, actor: str = "sample-import") -> dict[str, Any]:
    """Persist a validated plan atomically; existing prototype IDs are idempotent.

    Missing local files are intentionally metadata-only. No storage object or
    playback resource is manufactured from a URL or generated-sample marker.
    """
    if not plan.get("valid") or plan.get("issues") or not plan.get("records"):
        raise ValueError("import plan must be valid and contain records")
    # Validate all identities and links before opening the transaction.
    seen_ids = set()
    for row in plan["records"]:
        if not row.get("sample_id") or not row.get("title"):
            raise ValueError("each import row needs a sample ID and work title")
        if row["sample_id"] in seen_ids:
            raise ValueError(f"duplicate sample ID: {row['sample_id']}")
        seen_ids.add(row["sample_id"])
        url = row.get("source_url")
        if not url or urlparse(url).scheme not in {"https", "http"}:
            raise ValueError(f"{row['sample_id']}: source URL required")
    result = {"imported": [], "existing": []}
    try:
        with session.begin():
            batch = ImportBatch(label="prototype sample manifest", source_kind="design_demos",
                                status="running", notes=plan.get("source_manifest"))
            session.add(batch)
            session.flush()
            for row in plan["records"]:
                external = session.scalar(select(ExternalIdentifier).where(
                    ExternalIdentifier.namespace == "prototype_audio_sample",
                    ExternalIdentifier.identifier == row["sample_id"]))
                if external:
                    result["existing"].append(row["sample_id"])
                    continue
                work_id, rec_id = uuid.uuid4(), uuid.uuid4()
                slug = re.sub(r"[^a-z0-9-]+", "-", row["sample_id"].lower()).strip("-")
                work = Work(work_id=work_id, slug=f"sample-{slug}", canonical_title=row["title"],
                            work_type="song", language="zh-CN", research_status="discovered",
                            rights_status="unknown", quality_status="unreviewed",
                            access_method="source_link", publication_status="draft",
                            import_batch_id=batch.import_batch_id,
                            metadata_={"sample_type": "generated" if row.get("generated_demonstration") else "research", "source_manifest": plan.get("source_manifest")})
                session.add(work)
                rec = RecordingVersion(recording_version_id=rec_id, work_id=work_id,
                                       version_label="Prototype sample", version_kind="other",
                                       is_historical_first=False, metadata_={"sample_id": row["sample_id"], "generated_demonstration": bool(row.get("generated_demonstration"))})
                session.add(rec)
                session.flush()
                source = SourceRecord(supports_entity_type="recording_version", supports_entity_id=rec_id,
                                      source_type="web_page", source_title=row.get("source_title") or row["title"], source_url=row["source_url"],
                                      evidence_scope="recording", confidence="low", verification_status="unchecked",
                                      evidence_note="Imported from prototype manifest; source content not independently verified.")
                session.add(source)
                session.flush()
                rec.source_record_id = source.source_record_id
                if row.get("media_path"):
                    media_path = Path(row["media_path"]).resolve()
                    if not media_path.is_file():
                        raise ValueError(f"{row['sample_id']}: media file disappeared after validation")
                    digest = hashlib.sha256(media_path.read_bytes()).hexdigest()
                    asset_id = uuid.uuid4()
                    suffix = media_path.suffix.lower()
                    mime = mimetypes.guess_type(media_path.name)[0]
                    asset = MediaAsset(asset_id=asset_id, work_id=work_id, recording_version_id=rec_id,
                                       asset_role="recording", media_type="audio", mime_type=mime,
                                       file_extension=suffix, file_size_bytes=media_path.stat().st_size,
                                       checksum_sha256=digest, rights_status="pending", publication_status="draft",
                                       storage_note="Existing local media; imported in place, never copied or moved.")
                    session.add(asset)
                    session.flush()
                    rec.primary_asset_id = asset_id
                    # Local reference stays relative to the repo when possible.
                    from app.core.config import REPO_ROOT
                    try:
                        object_key = media_path.relative_to(REPO_ROOT).as_posix()
                    except ValueError:
                        object_key = media_path.as_posix()
                    from app.models.media import StorageLocation
                    session.add(StorageLocation(asset_id=asset_id, provider="local", object_key=object_key,
                                                is_primary=True, byte_size=asset.file_size_bytes,
                                                checksum_sha256=digest))
                    session.add(RightsRecord(subject_type="media_asset", subject_id=asset_id,
                                             rights_status="pending", source_record_id=source.source_record_id,
                                             evidence_note="Media rights pending; source URL is not a distribution grant."))
                rights = RightsRecord(subject_type="recording_version", subject_id=rec_id,
                                      rights_status="pending" if row.get("rights_status") == "pending" else "unknown",
                                      source_record_id=source.source_record_id,
                                      evidence_note="Rights require human verification; import grants no public-use permission.")
                session.add(rights)
                session.add(ExternalIdentifier(namespace="prototype_audio_sample", identifier=row["sample_id"], work_id=work_id,
                                               note="Imported from design-demos/audio/samples.json"))
                session.add(AuditLog(entity_type="work", entity_id=work_id, action="sample_imported", actor=actor,
                                     after={"sample_id": row["sample_id"], "batch_id": str(batch.import_batch_id)}, import_batch_id=batch.import_batch_id))
                result["imported"].append(row["sample_id"])
            batch.status = "completed"
            batch.counts = {"imported": len(result["imported"]), "existing": len(result["existing"])}
    except IntegrityError:
        session.rollback()
        existing_ids = set(session.scalars(select(ExternalIdentifier.identifier).where(
            ExternalIdentifier.namespace == "prototype_audio_sample",
            ExternalIdentifier.identifier.in_([r["sample_id"] for r in plan["records"]]),
        )).all())
        if len(existing_ids) != len(plan["records"]):
            raise
        result = {"imported": [], "existing": [r["sample_id"] for r in plan["records"]]}
    if result["imported"]:
        result["batch_id"] = str(batch.import_batch_id)
    return result
