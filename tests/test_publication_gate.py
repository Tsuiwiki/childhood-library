"""DATABASE_DESIGN.md section 4 publication gate, five independent checks."""
from dataclasses import fields
from datetime import date, timedelta

import pytest

from app.domain.publication_gate import (
    GateInput,
    PendingObject,
    PlaybackCandidate,
    ReviewCandidate,
    RightsClearance,
    evaluate_publication_gate,
    rights_clearance_is_valid,
)
from app.domain.status import QualityStatus

TODAY = date(2026, 11, 29)
VALID_CLEARANCE = RightsClearance(
    status="verified",
    valid_from=TODAY - timedelta(days=1),
    valid_until=TODAY + timedelta(days=30),
    permitted_uses=("publication",),
    territory=("CN",),
)


def approved_payload(**overrides):
    base = dict(
        quality_status=QualityStatus.SUITABLE.value,
        pending_objects=(
            PendingObject("work_version", "wv-1", (VALID_CLEARANCE,)),
            PendingObject("media_asset", "ma-1", (VALID_CLEARANCE,)),
        ),
        playback_resources=(
            PlaybackCandidate("pr-1", review_status="approved"),
        ),
        editorial_reviews=(
            ReviewCandidate("rv-1", "core", is_binding=True),
        ),
        audit_log_present=True,
        required_use="publication",
        territory="CN",
        evaluation_date=TODAY,
    )
    base.update(overrides)
    return GateInput(**base)


def test_full_gate_passes():
    result = evaluate_publication_gate(approved_payload())
    assert result.allowed is True
    assert result.issues == ()


def test_gate_requires_an_explicit_utc_calendar_date():
    result = evaluate_publication_gate(approved_payload(evaluation_date=None))
    assert result.allowed is False
    assert any("evaluation_date" in issue and "UTC" in issue for issue in result.issues)


def test_gate_rejects_unsuitable_quality():
    result = evaluate_publication_gate(
        approved_payload(quality_status="unreviewed")
    )
    assert result.allowed is False
    assert any("quality_status" in issue for issue in result.issues)


def test_gate_rejects_unverified_rights_per_object():
    result = evaluate_publication_gate(
        approved_payload(
            pending_objects=(PendingObject("media_asset", "ma-1"),)
        )
    )
    assert result.allowed is False
    assert any("no live verified rights for media_asset:ma-1" in i for i in result.issues)


def test_gate_rejects_unapproved_playback():
    result = evaluate_publication_gate(
        approved_payload(
            playback_resources=(
                PlaybackCandidate("pr-1", review_status="pending"),
            )
        )
    )
    assert result.allowed is False
    assert any("not approved" in i for i in result.issues)


def test_gate_rejects_embed_without_permission():
    result = evaluate_publication_gate(
        approved_payload(
            playback_resources=(
                PlaybackCandidate(
                    "pr-1", review_status="approved", embed_enabled=True
                ),
            )
        )
    )
    assert result.allowed is False
    assert any("embed enabled without permission" in i for i in result.issues)


def test_gate_rejects_ai_only_review():
    result = evaluate_publication_gate(
        approved_payload(
            editorial_reviews=(
                ReviewCandidate("rv-ai", "core", is_binding=False),
            )
        )
    )
    assert result.allowed is False
    assert any("binding positive editorial review" in i for i in result.issues)


def test_gate_rejects_not_recommended_review():
    result = evaluate_publication_gate(
        approved_payload(
            editorial_reviews=(
                ReviewCandidate("rv-1", "not_recommended", is_binding=True),
            )
        )
    )
    assert result.allowed is False


def test_gate_requires_audit_log():
    result = evaluate_publication_gate(approved_payload(audit_log_present=False))
    assert result.allowed is False
    assert any("audit log" in i for i in result.issues)


def valid_rights(**overrides):
    values = dict(
        status="verified",
        valid_from=TODAY,
        valid_until=TODAY,
        evaluation_date=TODAY,
        permitted_uses=("publication",),
        territory=("CN",),
        required_use="publication",
        required_territory="CN",
    )
    values.update(overrides)
    return rights_clearance_is_valid(**values)


def test_rights_clearance_checks_inclusive_dates_use_and_territory():
    assert valid_rights() is True
    assert valid_rights(evaluation_date=None) is False
    assert valid_rights(valid_from=None, valid_until=None) is True
    assert valid_rights(valid_from=TODAY + timedelta(days=1)) is False
    assert valid_rights(valid_until=TODAY - timedelta(days=1)) is False
    assert valid_rights(status="revoked") is False
    assert valid_rights(status="restricted") is False
    assert valid_rights(permitted_uses=("internal_research",)) is False
    assert valid_rights(territory=("US",)) is False
    assert valid_rights(required_use="") is False
    assert valid_rights(required_territory="") is False


@pytest.mark.parametrize(
    "clearance",
    [
        RightsClearance(
            status="verified",
            valid_from=TODAY + timedelta(days=1),
            permitted_uses=("publication",),
            territory=("CN",),
        ),
        RightsClearance(
            status="verified",
            valid_until=TODAY - timedelta(days=1),
            permitted_uses=("publication",),
            territory=("CN",),
        ),
        RightsClearance(
            status="revoked",
            permitted_uses=("publication",),
            territory=("CN",),
        ),
        RightsClearance(
            status="verified",
            permitted_uses=("internal_research",),
            territory=("CN",),
        ),
        RightsClearance(
            status="verified",
            permitted_uses=("publication",),
            territory=("US",),
        ),
    ],
)
def test_formal_gate_rejects_incomplete_or_inactive_clearance(clearance):
    result = evaluate_publication_gate(
        approved_payload(
            pending_objects=(PendingObject("media_asset", "ma-1", (clearance,)),)
        )
    )
    assert result.allowed is False
    assert any("no live verified rights" in issue for issue in result.issues)


def test_gate_requires_objects_and_one_valid_clearance_among_many():
    assert evaluate_publication_gate(approved_payload(pending_objects=())).allowed is False
    result = evaluate_publication_gate(
        approved_payload(
            pending_objects=(
                PendingObject(
                    "media_asset",
                    "ma-1",
                    (RightsClearance(status="revoked"), VALID_CLEARANCE),
                ),
            )
        )
    )
    assert result.allowed is True


def test_research_status_is_not_a_gate_input_and_rights_boolean_is_gone():
    names = {field.name for field in fields(GateInput)}
    assert "research_status" not in names
    assert "rights_status" not in names
    assert "rights_verified" not in {field.name for field in fields(PendingObject)}
