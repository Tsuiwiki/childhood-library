"""Transactional publishing command backed by the full application gate."""
from __future__ import annotations

import uuid
from collections.abc import Callable
from dataclasses import replace
from datetime import date, datetime, timezone

from sqlalchemy.orm import Session

from app.domain.publication_gate import (
    GateInput,
    GateResult,
    RightsClearance,
    evaluate_publication_gate,
)
from app.domain.status import PublicationStatus
from app.models.rights import RightsRecord
from app.models.support import AuditLog
from app.models.work import Work


class PublicationRejected(Exception):
    """The command failed closed and did not mutate publication state."""

    def __init__(self, result: GateResult):
        super().__init__("; ".join(result.issues))
        self.result = result


def clearance_from_record(record: RightsRecord) -> RightsClearance:
    """Map every authorization dimension; never collapse a row to a boolean."""
    return RightsClearance(
        status=record.rights_status,
        valid_from=record.valid_from,
        valid_until=record.valid_until,
        permitted_uses=tuple(record.permitted_uses or ()),
        territory=tuple(record.territory or ()),
    )


class PublicationService:
    def __init__(
        self,
        session: Session,
        *,
        actor: str,
        clock: Callable[[], datetime] | None = None,
    ) -> None:
        self.session = session
        self.actor = actor
        self.clock = clock or (lambda: datetime.now(timezone.utc))

    def _utc_evaluation_date(self) -> date:
        current = self.clock()
        if (
            not isinstance(current, datetime)
            or current.tzinfo is None
            or current.utcoffset() is None
        ):
            raise ValueError("publication clock must return a timezone-aware datetime")
        return current.astimezone(timezone.utc).date()

    def publish_work(self, work_id: uuid.UUID, payload: GateInput) -> GateResult:
        """Evaluate the complete gate, then publish and audit in one transaction.

        Quality comes from the loaded work, not from caller overrides. The audit
        rule is satisfied by the AuditLog written by this command on success.
        Rights records remain full objects and are evaluated by the shared gate.
        """
        work = self.session.get(Work, work_id)
        if work is None:
            raise KeyError(str(work_id))

        effective = replace(
            payload,
            quality_status=work.quality_status,
            audit_log_present=True,
            evaluation_date=(
                payload.evaluation_date
                if payload.evaluation_date is not None
                else self._utc_evaluation_date()
            ),
        )
        result = evaluate_publication_gate(effective)
        if not result.allowed:
            raise PublicationRejected(result)

        before = {"publication_status": work.publication_status}
        work.publication_status = PublicationStatus.PUBLISHED.value
        try:
            self.session.add(
                AuditLog(
                    entity_type="work",
                    entity_id=work_id,
                    action="publish",
                    actor=self.actor,
                    before=before,
                    after={
                        "publication_status": work.publication_status,
                        "required_use": payload.required_use,
                        "territory": payload.territory,
                        "evaluation_date": effective.evaluation_date.isoformat(),
                        "evaluation_date_timezone": "UTC",
                    },
                )
            )
            self.session.commit()
        except Exception:
            self.session.rollback()
            raise
        return result
