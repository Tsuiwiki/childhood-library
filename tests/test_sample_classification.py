"""A01: Python builders must not infer open rights from a missing category."""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
MODULE_PATH = ROOT / "design-demos" / "build_works.py"
SPEC = importlib.util.spec_from_file_location("r0_build_works", MODULE_PATH)
assert SPEC and SPEC.loader
build_works = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(build_works)


def test_missing_sample_type_is_unclassified_in_python_builder():
    assert build_works.sample_category({}) == "unclassified"
    assert build_works.sample_category({"sampleType": "open"}) == "open"
    assert build_works.sample_category({"sampleType": "internal"}) == "internal"
    assert build_works.sample_category({"sampleType": "generated"}) == "generated"


@pytest.mark.parametrize(
    "value",
    [None, "OPEN", " open ", "unknown", 42, True, {}, ["open"]],
)
def test_illegal_or_unknown_sample_type_is_unclassified_in_python_builder(value):
    assert build_works.sample_category({"sampleType": value}) == "unclassified"


def test_existing_english_records_stay_unmodified_and_unclassified():
    records = json.loads(
        (ROOT / "design-demos" / "audio" / "samples.json").read_text(encoding="utf-8")
    )
    by_id = {record["id"]: record for record in records}
    expected_licenses = {
        "EN-T01": "CC BY-SA 3.0",
        "EN-T02": "CC0 1.0",
        "EN-T03": "CC BY 3.0",
    }
    for work_id, license_name in expected_licenses.items():
        record = by_id[work_id]
        assert "sampleType" not in record
        assert build_works.sample_category(record) == "unclassified"
        assert record["license"] == license_name
