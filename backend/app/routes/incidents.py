import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from redis.exceptions import RedisError
from rq import Queue

from app.deps import CurrentUser, DbSession, FoundProject
from app.models import Incident
from app.queue import get_queue
from app.schemas import (
    ErrorBucket,
    EventOut,
    IncidentErrorsOut,
    IncidentOut,
    IncidentsOut,
    PostmortemOut,
)
from app.services import incidents as service
from app.services import postmortems
from app.services.projects import can_see

router = APIRouter(prefix="/incidents", tags=["incidents"])


@router.get("", response_model=IncidentsOut)
def list_incidents(
    db: DbSession, project: FoundProject, limit: Annotated[int, Query(ge=1, le=200)] = 50
) -> IncidentsOut:
    """A project's incidents, newest first. Without ?project= it's the public demo."""
    found = [IncidentOut.model_validate(i) for i in service.list_incidents(db, project.id, limit)]
    return IncidentsOut(incidents=found, count=len(found))


def find_incident(incident_id: uuid.UUID, db: DbSession, user: CurrentUser) -> Incident:
    incident = service.get_incident(db, incident_id)
    # The same answer whether it doesn't exist or isn't yours, so ids can't be probed.
    if incident is None or not can_see(db, user, incident.project_id):
        raise HTTPException(404, "No such incident")
    return incident


FoundIncident = Annotated[Incident, Depends(find_incident)]


@router.get("/{incident_id}", response_model=IncidentOut)
def get_incident(incident: FoundIncident) -> IncidentOut:
    return IncidentOut.model_validate(incident)


@router.get("/{incident_id}/errors", response_model=IncidentErrorsOut)
def get_incident_errors(incident: FoundIncident, db: DbSession) -> IncidentErrorsOut:
    """Errors over time, from 15 minutes before the incident to 5 minutes after it."""
    size, buckets, first = service.errors_around(db, incident, datetime.now(UTC))
    return IncidentErrorsOut(
        bucket_minutes=size,
        buckets=[ErrorBucket(start=start, errors=errors) for start, errors in buckets],
        example=EventOut.model_validate(first) if first else None,
    )


@router.get("/{incident_id}/postmortem", response_model=PostmortemOut | None)
def get_postmortem(incident: FoundIncident, db: DbSession) -> PostmortemOut | None:
    """The report about this incident, or null if none has been written."""
    return postmortems.get_postmortem(db, incident)


@router.post("/{incident_id}/postmortem", response_model=PostmortemOut)
def write_postmortem(
    incident: FoundIncident, db: DbSession, queue: Annotated[Queue, Depends(get_queue)]
) -> PostmortemOut:
    """Write the report, or return the existing one if it can't be improved.

    Takes up to a minute. Answers 409 if it is already being written.
    """
    existing = postmortems.get_postmortem(db, incident)
    if existing and not existing.can_rewrite:
        return existing

    # Two people clicking at once must not use up the AI's free quota twice.
    lock = f"blackbox:writing-postmortem:{incident.id}"
    try:
        locked = queue.connection.set(lock, "1", nx=True, ex=90)
    except RedisError as exc:
        raise HTTPException(503, "Queue unavailable, try again") from exc
    if not locked:
        raise HTTPException(409, "This report is already being written")
    try:
        return postmortems.write_postmortem(db, incident, datetime.now(UTC))
    finally:
        queue.connection.delete(lock)
