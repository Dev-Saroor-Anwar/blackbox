import uuid
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import Event
from app.schemas import EventIn


def ingest_event(db: Session, project_id: uuid.UUID, data: EventIn) -> tuple[Event, bool]:
    """Save an event, ignoring it if we already have it.

    Returns (event, created). Sources like GitHub can deliver the same webhook more than
    once, so a repeat of (project, source, external_id) returns the stored event instead of failing.
    The check and the insert happen in one statement, so two copies arriving at the same
    moment can't both be saved.
    """
    stmt = (
        insert(Event)
        .values(project_id=project_id, **data.model_dump())
        .on_conflict_do_nothing(constraint="uq_events_project_source_external_id")
        .returning(Event)
    )
    created = db.scalars(stmt).one_or_none()
    db.commit()
    if created is not None:
        return created, True

    existing = db.scalars(
        select(Event).where(
            Event.project_id == project_id,
            Event.source == data.source,
            Event.external_id == data.external_id,
        )
    ).one()
    return existing, False


def get_timeline(
    db: Session,
    project_id: uuid.UUID,
    start: datetime | None = None,
    end: datetime | None = None,
    sources: list[str] | None = None,
    limit: int = 500,
    newest_first: bool = False,
) -> list[Event]:
    """Events in the order they happened (by occurred_at, not by when we received them).

    When there are more than `limit`, you get the oldest ones, or the newest ones if
    `newest_first` is set.
    """
    stmt = select(Event).where(Event.project_id == project_id)
    if start is not None:
        stmt = stmt.where(Event.occurred_at >= start)
    if end is not None:
        stmt = stmt.where(Event.occurred_at <= end)
    if sources:
        stmt = stmt.where(Event.source.in_(sources))
    # Sources like GitHub only give whole seconds, so ties are common. Fall back to the order
    # we received them in, then to id so the result is always the same.
    order = (Event.occurred_at, Event.received_at, Event.id)
    if newest_first:
        order = tuple(column.desc() for column in order)
    stmt = stmt.order_by(*order).limit(limit)
    return list(db.scalars(stmt))
