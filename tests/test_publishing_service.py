"""A03: the formal publish command cannot bypass full rights evaluation."""
from __future__ import annotations

import uuid
from dataclasses import replace
from datetime import date, datetime, timedelta, timezone

import pytest

pytest.importorskip("sqlalchemy")

from app.domain.publication_gate import (  # noqa: E402
    GateInput,
    PendingObject,
    PlaybackCandidate,
    ReviewCandidate,
    RightsClearance,
)
from app.domain.publishing import (  # noqa: E402
    PublicationRejected,
    PublicationService,
    clearance_from_record,
)
from app.models.rights import RightsRecord  # noqa: E402
from app.models.support import AuditLog  # noqa: E402
from app.models.work import Work  # noqa: E402

TODAY = date(2026, 11, 29)
CLEARANCE = RightsClearance(
    status="verified",
    valid_from=TODAY - timedelta(days=1),
    valid_until=TODAY + timedelta(days=1),
    permitted_uses=("publication",),
    territory=("CN",),
)


class FakeSession:
    def __init__(self, work: Work):
        self.work = work
        self.audit_logs: list[AuditLog] = []
        self.pending: list[AuditLog] = []
        self.fail_next_commit = False
        self.rollback_count = 0

    def get(self, model, work_id):
        assert model is Work
        assert work_id == self.work.work_id
        return self.work

    def add(self, value):
        assert isinstance(value, AuditLog)
        self.pending.append(value)

    def commit(self):
        if self.fail_next_commit:
            self.fail_next_commit = False
            raise RuntimeError("injected publish commit failure")
        self.audit_logs.extend(self.pending)
        self.pending.clear()

    def rollback(self):
        self.work.publication_status = "draft"
        self.pending.clear()
        self.rollback_count += 1


def make_work():
    return Work(
        work_id=uuid.uuid4(),
        slug="a03-test",
        canonical_title="A03 test",
        quality_status="suitable",
        publication_status="draft",
    )


def make_payload(clearance: RightsClearance = CLEARANCE):
    return GateInput(
        quality_status="unreviewed",  # command must use the loaded work instead
        pending_objects=(PendingObject("work", "work-1", (clearance,)),),
        playback_resources=(PlaybackCandidate("playback-1", "approved"),),
        editorial_reviews=(ReviewCandidate("review-1", "core"),),
        audit_log_present=False,  # command supplies its own transactional audit
        required_use="publication",
        territory="CN",
        evaluation_date=TODAY,
    )


def test_publish_command_uses_full_gate_and_writes_audit():
    session = FakeSession(make_work())
    service = PublicationService(session, actor="editor")

    result = service.publish_work(session.work.work_id, make_payload())

    assert result.allowed is True
    assert session.work.publication_status == "published"
    assert [entry.action for entry in session.audit_logs] == ["publish"]
    assert session.audit_logs[0].after["territory"] == "CN"
    assert session.audit_logs[0].after["evaluation_date"] == "2026-11-29"
    assert session.audit_logs[0].after["evaluation_date_timezone"] == "UTC"


def test_publish_command_derives_utc_date_from_aware_clock():
    session = FakeSession(make_work())
    clock = lambda: datetime(  # noqa: E731
        2026, 11, 29, 20, 30, tzinfo=timezone(timedelta(hours=-5))
    )
    service = PublicationService(session, actor="editor", clock=clock)
    payload = replace(make_payload(), evaluation_date=None)

    result = service.publish_work(session.work.work_id, payload)

    assert result.allowed is True
    assert session.audit_logs[0].after["evaluation_date"] == "2026-11-30"


def test_publish_command_uses_utc_not_the_clocks_local_calendar_date():
    session = FakeSession(make_work())
    clock = lambda: datetime(  # noqa: E731
        2026, 11, 29, 20, 30, tzinfo=timezone(timedelta(hours=-5))
    )
    service = PublicationService(session, actor="editor", clock=clock)
    payload = replace(
        make_payload(replace(CLEARANCE, valid_until=TODAY)), evaluation_date=None
    )

    with pytest.raises(PublicationRejected):
        service.publish_work(session.work.work_id, payload)

    assert session.work.publication_status == "draft"
    assert session.audit_logs == []


def test_publish_command_rejects_naive_clock_before_mutation():
    session = FakeSession(make_work())
    service = PublicationService(
        session, actor="editor", clock=lambda: datetime(2026, 11, 29, 12, 0)
    )

    with pytest.raises(ValueError, match="timezone-aware"):
        service.publish_work(
            session.work.work_id, replace(make_payload(), evaluation_date=None)
        )

    assert session.work.publication_status == "draft"
    assert session.audit_logs == []


@pytest.mark.parametrize(
    "clearance",
    [
        replace(CLEARANCE, valid_from=TODAY + timedelta(days=1)),
        replace(CLEARANCE, valid_until=TODAY - timedelta(days=1)),
        replace(CLEARANCE, status="revoked"),
        replace(CLEARANCE, permitted_uses=("internal_research",)),
        replace(CLEARANCE, territory=("US",)),
    ],
)
def test_publish_command_fails_closed_without_partial_publication(clearance):
    session = FakeSession(make_work())
    service = PublicationService(session, actor="editor")

    with pytest.raises(PublicationRejected) as caught:
        service.publish_work(session.work.work_id, make_payload(clearance))

    assert caught.value.result.allowed is False
    assert session.work.publication_status == "draft"
    assert session.audit_logs == []


def test_publish_commit_failure_rolls_back_state_and_audit():
    session = FakeSession(make_work())
    session.fail_next_commit = True
    service = PublicationService(session, actor="editor")

    with pytest.raises(RuntimeError, match="publish commit failure"):
        service.publish_work(session.work.work_id, make_payload())

    assert session.rollback_count == 1
    assert session.work.publication_status == "draft"
    assert session.audit_logs == []


def test_rights_record_mapping_preserves_every_gate_dimension():
    record = RightsRecord(
        subject_type="work",
        subject_id=uuid.uuid4(),
        rights_status="verified",
        valid_from=TODAY,
        valid_until=TODAY + timedelta(days=1),
        permitted_uses=["publication"],
        territory=["CN"],
    )
    clearance = clearance_from_record(record)
    assert clearance.status == "verified"
    assert clearance.valid_from == TODAY
    assert clearance.valid_until == TODAY + timedelta(days=1)
    assert clearance.permitted_uses == ("publication",)
    assert clearance.territory == ("CN",)
