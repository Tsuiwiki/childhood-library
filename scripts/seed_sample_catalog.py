#!/usr/bin/env python3
"""Seed eligible existing prototype recordings into the configured dev DB.

Dry-run is the default. Use --apply to persist. This script never downloads,
moves, or copies media, and never creates playback resources.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from urllib.parse import urlparse
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import REPO_ROOT, get_settings
from app.db.session import session_factory
from app.ingestion.sample_import import build_import_plan, persist_import_plan


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true", help="write eligible records to configured dev database")
    args = parser.parse_args()
    manifest = REPO_ROOT / "design-demos/audio/samples.json"
    root = manifest.parent
    raw = json.loads(manifest.read_text(encoding="utf-8"))
    eligible: set[str] = set()
    excluded: dict[str, str] = {}
    for item in raw:
        sid = str(item.get("id") or "<missing id>")
        source = item.get("sourcePage")
        path = (root / item["file"]).resolve() if item.get("file") else None
        source_ok = bool(source and urlparse(str(source)).scheme in {"https", "http"} and item.get("sourceTitle"))
        if item.get("sampleType") == "generated":
            excluded[sid] = "generated demonstration"
        elif item.get("sampleType") not in {"internal", "open"}:
            excluded[sid] = "sample type missing or unknown"
        elif not source_ok:
            excluded[sid] = "source title or absolute HTTP(S) URL missing"
        elif not path or root.resolve() not in path.parents:
            excluded[sid] = "media path missing or outside audio root"
        elif not path.is_file():
            excluded[sid] = "referenced local media absent"
        else:
            eligible.add(sid)
    grouped: dict[str, list[str]] = {}
    for sid, reason in excluded.items():
        grouped.setdefault(reason, []).append(sid)
    print(json.dumps({"manifest": str(manifest), "eligible_count": len(eligible),
                      "eligible_ids": sorted(eligible), "excluded_count": len(excluded),
                      "exclusions": {reason: {"count": len(ids), "sample_ids": sorted(ids)}
                                     for reason, ids in grouped.items()}, "apply": args.apply},
                     ensure_ascii=False, indent=2))
    if not args.apply or not eligible:
        return 0
    if not get_settings().database_url:
        parser.error("DATABASE_URL is not configured; refusing to write")
    plan = build_import_plan(manifest, root, sample_ids=eligible)
    if not plan["valid"]:
        parser.error("eligible sample plan failed validation: " + "; ".join(plan["issues"]))
    with session_factory()() as session:
        print(json.dumps(persist_import_plan(session, plan), ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
