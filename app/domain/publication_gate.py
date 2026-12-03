"""Application-layer publication gate (DATABASE_DESIGN.md section 4).

The database enforces the single-table part (quality_status must be suitable
when published). Everything that spans objects - full rights records, playback
approval, editorial review, audit trail - is checked here and used by the
publishing command in ``app.domain.publishing``.

Research status is deliberately NOT an input: rights unknown must never block
internal research registration, only publication.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from app.domain.status import QualityStatus, RightsStatus
from app.models.enums import ReviewConclusion, ReviewStatus


def _contains(values: tuple[str, ...], expected: str) -> bool:
    target = expected.strip().casefold()
    return bool(target) and any(value.strip().casefold() == target for value in values)


def rights_clearance_is_valid(
    status: str,
    valid_until: date | None = None,
    evaluation_date: date | None = None,
    *,
    valid_from: date | None = None,
    permitted_uses: tuple[str, ...] = (),
    territory: tuple[str, ...] = (),
    required_use: str = "",
    required_territory: str = "",
) -> bool:
    """Verify status, inclusive date range, purpose and territory together.

    Public actions must supply an explicit purpose and territory. Omitting them
    fails closed instead of preserving the old boolean-style bypass.
    """
    if evaluation_date is None or type(evaluation_date) is not date:
        return False
    current = evaluation_date
    if status != RightsStatus.VERIFIED.value:
        return False
    if valid_from is not None and valid_from > current:
        return False
    if valid_until is not None and valid_until < current:
        return False
    if valid_from is not None and valid_until is not None and valid_until < valid_from:
        return False
    if not _contains(permitted_uses, required_use):
        return False
    if not _contains(territory, required_territory):
        return False
    return True


@dataclass(frozen=True)
class RightsClearance:
    status: str = RightsStatus.UNKNOWN.value
    valid_from: date | None = None
    valid_until: date | None = None
    permitted_uses: tuple[str, ...] = ()
    territory: tuple[str, ...] = ()


@dataclass(frozen=True)
class PendingObject:
    object_type: str
    object_id: str
    rights_clearances: tuple[RightsClearance, ...] = ()


@dataclass(frozen=True)
class PlaybackCandidate:
    resource_id: str
    review_status: str = ReviewStatus.PENDING.value
    embed_allowed: bool = False
    embed_enabled: bool = False


@dataclass(frozen=True)
class ReviewCandidate:
    review_id: str
    conclusion: str
    is_binding: bool = True


@dataclass(frozen=True)
class GateInput:
    quality_status: str
    pending_objects: tuple[PendingObject, ...] = ()
    playback_resources: tuple[PlaybackCandidate, ...] = ()
    editorial_reviews: tuple[ReviewCandidate, ...] = ()
    audit_log_present: bool = False
    required_use: str = "publication"
    territory: str = ""
    evaluation_date: date | None = None


@dataclass(frozen=True)
class GateResult:
    allowed: bool
    issues: tuple[str, ...]


def evaluate_publication_gate(payload: GateInput) -> GateResult:
    issues: list[str] = []
    if payload.evaluation_date is None:
        issues.append("evaluation_date (UTC calendar date) is required")

    # 1. Aesthetic / quality gate.
    if payload.quality_status != QualityStatus.SUITABLE.value:
        issues.append("quality_status must be 'suitable'")

    # 2. Every object that would become public needs at least one complete,
    #    currently live clearance for this exact publication context.
    if not payload.pending_objects:
        issues.append("no objects supplied for publication")
    if not payload.territory.strip():
        issues.append("publication territory is required")
    for obj in payload.pending_objects:
        cleared = any(
            rights_clearance_is_valid(
                clearance.status,
                clearance.valid_until,
                payload.evaluation_date,
                valid_from=clearance.valid_from,
                permitted_uses=clearance.permitted_uses,
                territory=clearance.territory,
                required_use=payload.required_use,
                required_territory=payload.territory,
            )
            for clearance in obj.rights_clearances
        )
        if not cleared:
            issues.append(
                "no live verified rights for %s:%s (use=%s, territory=%s)"
                % (obj.object_type, obj.object_id, payload.required_use, payload.territory)
            )

    # 3. Playback entries must be approved; embedding needs its own permission.
    if not payload.playback_resources:
        issues.append("no playback resource approved for publication")
    for resource in payload.playback_resources:
        if resource.review_status != ReviewStatus.APPROVED.value:
            issues.append(
                "playback resource %s is not approved" % resource.resource_id
            )
        if resource.embed_enabled and not resource.embed_allowed:
            issues.append(
                "embed enabled without permission on %s" % resource.resource_id
            )

    # 4. A binding, positive editorial review must exist. AI suggestions do not
    #    count (PROJECT_PRINCIPLES.md: AI only advises).
    binding = [review for review in payload.editorial_reviews if review.is_binding]
    positive = [
        review
        for review in binding
        if review.conclusion != ReviewConclusion.NOT_RECOMMENDED.value
    ]
    if not positive:
        issues.append("no binding positive editorial review")

    # 5. Every change must be auditable.
    if not payload.audit_log_present:
        issues.append("audit log entry missing")

    return GateResult(allowed=not issues, issues=tuple(issues))
