import json

from app.ingestion.sample_import import build_import_plan


def test_manifest_import_plan_is_auditable_and_never_public(tmp_path):
    (tmp_path / "clip.mp3").write_bytes(b"sample")
    manifest = tmp_path / "manifest.json"
    manifest.write_text(json.dumps([
        {"id": "a", "workTitle": "作品", "file": "clip.mp3", "sampleType": "internal", "sourcePage": "https://example.org/source", "license": "待核验"},
        {"id": "b", "workTitle": "示范", "file": "gone.wav", "sampleType": "generated", "sourcePage": "https://example.org/rule"},
    ]))
    plan = build_import_plan(manifest, tmp_path)
    assert plan["count"] == 2
    assert plan["valid"] is False  # missing media is a blocking reference error
    assert plan["records"][0]["rights_status"] == "pending"
    assert plan["records"][0]["publication_status"] == "draft"
    assert plan["records"][0]["playback_eligible"] is False
    assert plan["records"][1]["generated_demonstration"] is True
    assert plan["records"][1]["recording_kind"] != "historical_first"


def test_path_traversal_is_rejected(tmp_path):
    manifest = tmp_path / "manifest.json"
    manifest.write_text(json.dumps([{"id": "x", "file": "../escape", "sampleType": "internal", "sourcePage": "https://example.org"}]))
    plan = build_import_plan(manifest, tmp_path)
    assert not plan["valid"]
    assert any("escapes media root" in item for item in plan["issues"])
