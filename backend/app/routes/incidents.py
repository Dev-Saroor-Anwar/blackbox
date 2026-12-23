import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query

from app.deps import DbSession
from app.models import Incident
from app.schemas import ErrorBucket, EventOut, IncidentErrorsOut, IncidentOut, IncidentsOut
from app.services import incidents as service

router = APIRouter(prefix="/incidents", tags=["incidents"])


@router.get("", response_model=IncidentsOut)
def list_incidents(db: DbSession, limit: Annotated[int, Query(ge=1, le=200)] = 50) -> IncidentsOut:
    """Incidents, newest first."""
    found = [IncidentOut.model_validate(i) for i in service.list_incidents(db, limit)]
    return IncidentsOut(incidents=found, count=len(found))


def find_incident(incident_id: uuid.UUID, db: DbSession) -> Incident:
    incident = service.get_incident(db, incident_id)
    if incident is None:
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
