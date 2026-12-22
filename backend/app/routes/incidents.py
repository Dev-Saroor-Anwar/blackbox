import uuid
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query

from app.deps import DbSession
from app.schemas import IncidentOut, IncidentsOut
from app.services import incidents as service

router = APIRouter(prefix="/incidents", tags=["incidents"])


@router.get("", response_model=IncidentsOut)
def list_incidents(db: DbSession, limit: Annotated[int, Query(ge=1, le=200)] = 50) -> IncidentsOut:
    """Incidents, newest first."""
    found = [IncidentOut.model_validate(i) for i in service.list_incidents(db, limit)]
    return IncidentsOut(incidents=found, count=len(found))


@router.get("/{incident_id}", response_model=IncidentOut)
def get_incident(incident_id: uuid.UUID, db: DbSession) -> IncidentOut:
    incident = service.get_incident(db, incident_id)
    if incident is None:
        raise HTTPException(404, "No such incident")
    return IncidentOut.model_validate(incident)
