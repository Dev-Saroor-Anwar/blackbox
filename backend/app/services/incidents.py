"""Spotting error spikes and turning them into incidents.

For each type of error, compare the last 60 seconds with the hour before. If the count is
more than 3 standard deviations above normal (a z-score above 3), open an incident.
"""

import math
import statistics
import uuid
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import Integer, cast, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import Event, Incident
from app.services.suspects import find_suspects

MINUTE = timedelta(minutes=1)
BASELINE_MINUTES = 60
Z_LIMIT = 3
# Fewer errors than this in a minute is never an incident, however quiet it was before.
MIN_ERRORS = 5
# An incident ends after this long without errors. Until then new errors join it, so an
# outage that stutters is one incident instead of many.
QUIET_PERIOD = timedelta(minutes=5)


@dataclass(frozen=True)
class Verdict:
    is_spike: bool
    baseline: float
    threshold: float


def judge(current: int, history: list[int]) -> Verdict:
    """Is `current` errors in a minute abnormal, given earlier per-minute counts?

    Random errors averaging m per minute naturally vary by about sqrt(m) (a Poisson
    process), so the deviation is never taken as less than that. Otherwise a perfectly
    steady 10 a minute would make 11 look like an outage.
    """
    mean = statistics.fmean(history) if history else 0.0
    deviation = max(statistics.pstdev(history), mean**0.5) if history else 0.0
    threshold = max(mean + Z_LIMIT * deviation, float(MIN_ERRORS))
    is_spike = current >= MIN_ERRORS and current > mean + Z_LIMIT * deviation
    return Verdict(is_spike, round(mean, 2), round(threshold, 2))


def detect_spikes(db: Session, now: datetime) -> dict[str, int]:
    """Update open incidents, resolve finished ones, open new ones and find their suspects."""
    _refresh_open_incidents(db, now)

    open_types = set(db.scalars(select(Incident.error_type).where(Incident.status == "open")))
    opened = 0
    for error_type, per_minute in _count_by_minute(db, now).items():
        if per_minute[0] == 0 or error_type in open_types:
            continue
        verdict = judge(per_minute[0], _normal_minutes(db, error_type, per_minute, now))
        if verdict.is_spike:
            opened += _open_incident(db, error_type, verdict, now)

    still_open = db.scalars(select(Incident).where(Incident.status == "open")).all()
    for incident in still_open:
        incident.suspects = [s.model_dump(mode="json") for s in find_suspects(db, incident)]
    db.commit()
    return {"opened": opened, "open": len(still_open)}


def list_incidents(db: Session, limit: int = 50) -> list[Incident]:
    """Newest first."""
    stmt = select(Incident).order_by(Incident.started_at.desc(), Incident.id).limit(limit)
    return list(db.scalars(stmt))


def get_incident(db: Session, incident_id: uuid.UUID) -> Incident | None:
    return db.get(Incident, incident_id)


# The chart shows this much time around an incident, in at most this many buckets.
CHART_BEFORE = 15 * MINUTE
CHART_AFTER = 5 * MINUTE
CHART_MAX_BUCKETS = 90


def errors_around(
    db: Session, incident: Incident, now: datetime
) -> tuple[int, list[tuple[datetime, int]], Event | None]:
    """(minutes per bucket, [(bucket start, errors)], the first error) for an incident.

    Buckets are lined up with the incident's start, so the jump is never split over two.
    """
    end = min(incident.last_error_at + CHART_AFTER, now)
    total = (end - incident.started_at + CHART_BEFORE) / MINUTE
    size = max(1, math.ceil(total / CHART_MAX_BUCKETS))
    start = incident.started_at - math.ceil(CHART_BEFORE / MINUTE / size) * size * MINUTE

    index = cast(
        func.floor(func.extract("epoch", Event.occurred_at - start) / (60 * size)), Integer
    )
    counts = dict(
        db.execute(
            select(index, func.count())
            .where(*_errors(incident.error_type, start, end))
            .group_by(index)
        ).all()
    )
    buckets = max(1, math.ceil((end - start) / (size * MINUTE)))
    # An error exactly at `end` belongs to the bucket after the last full one.
    buckets = max(buckets, max(counts, default=0) + 1)
    first = db.scalars(
        select(Event)
        .where(*_errors(incident.error_type, incident.started_at, end))
        .order_by(Event.occurred_at, Event.received_at)
        .limit(1)
    ).first()
    return size, [(start + i * size * MINUTE, counts.get(i, 0)) for i in range(buckets)], first


def _errors(error_type: str, start: datetime, end: datetime):
    """Filters for errors of one type, from start to end (both included)."""
    return (
        Event.source == "error",
        Event.type == error_type,
        Event.occurred_at >= start,
        Event.occurred_at <= end,
    )


def _refresh_open_incidents(db: Session, now: datetime) -> None:
    for incident in db.scalars(select(Incident).where(Incident.status == "open")):
        count, last = db.execute(
            select(func.count(), func.max(Event.occurred_at)).where(
                *_errors(incident.error_type, incident.started_at, now)
            )
        ).one()
        if last is not None:
            incident.error_count, incident.last_error_at = count, last
        if now - incident.last_error_at >= QUIET_PERIOD:
            incident.status, incident.resolved_at = "resolved", now
    db.flush()


def _count_by_minute(db: Session, now: datetime) -> dict[str, list[int]]:
    """{error type: counts}, where counts[0] is the last 60 s, counts[1] the 60 s before..."""
    minutes_ago = cast(func.floor(func.extract("epoch", now - Event.occurred_at) / 60), Integer)
    rows = db.execute(
        select(Event.type, minutes_ago, func.count())
        .where(
            Event.source == "error",
            Event.occurred_at > now - (BASELINE_MINUTES + 1) * MINUTE,
            Event.occurred_at <= now,
        )
        .group_by(Event.type, minutes_ago)
    )
    counts: dict[str, list[int]] = defaultdict(lambda: [0] * (BASELINE_MINUTES + 1))
    for error_type, ago, count in rows:
        counts[error_type][ago] = count
    return counts


def _normal_minutes(
    db: Session, error_type: str, per_minute: list[int], now: datetime
) -> list[int]:
    """The past hour without earlier incidents.

    Counting a previous outage as "normal" would raise the limit and hide the next one.
    """
    past = db.execute(
        select(Incident.started_at, Incident.last_error_at).where(
            Incident.error_type == error_type,
            Incident.last_error_at >= now - (BASELINE_MINUTES + 1) * MINUTE,
        )
    ).all()

    def in_incident(ago: int) -> bool:
        begin, end = now - (ago + 1) * MINUTE, now - ago * MINUTE
        return any(started <= end and last >= begin for started, last in past)

    return [per_minute[ago] for ago in range(1, BASELINE_MINUTES + 1) if not in_incident(ago)]


def _open_incident(db: Session, error_type: str, verdict: Verdict, now: datetime) -> int:
    count, first, last = db.execute(
        select(func.count(), func.min(Event.occurred_at), func.max(Event.occurred_at)).where(
            *_errors(error_type, now - MINUTE, now)
        )
    ).one()
    stmt = (
        insert(Incident)
        .values(
            id=uuid.uuid4(),
            status="open",
            error_type=error_type,
            started_at=first,
            last_error_at=last,
            detected_at=now,
            error_count=count,
            baseline_per_minute=verdict.baseline,
            threshold_per_minute=verdict.threshold,
        )
        # Two checks running at once can't both open one: the unique index stops the second.
        .on_conflict_do_nothing()
        .returning(Incident.id)
    )
    return 1 if db.scalar(stmt) else 0
