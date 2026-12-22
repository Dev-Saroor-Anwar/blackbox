from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import AwareDatetime
from rq import Queue

from app.deps import DbSession, require_api_key
from app.queue import get_queue
from app.schemas import EventIn, EventOut, EventSource, TimelineOut
from app.services.events import get_timeline, ingest_event
from app.workers.tasks import request_incident_check

router = APIRouter(tags=["events"])


@router.post(
    "/events",
    response_model=EventOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_api_key)],
    responses={200: {"description": "Already received; the stored event is returned"}},
)
def create_event(
    data: EventIn,
    db: DbSession,
    queue: Annotated[Queue, Depends(get_queue)],
    response: Response,
) -> EventOut:
    """Record one event. Sending the same event twice is safe: it is stored once."""
    event, created = ingest_event(db, data)
    if not created:
        response.status_code = status.HTTP_200_OK
    elif event.source == "error":
        request_incident_check(queue)
    return EventOut.model_validate(event)


@router.get("/timeline", response_model=TimelineOut)
def timeline(
    db: DbSession,
    start: Annotated[AwareDatetime | None, Query(alias="from")] = None,
    end: Annotated[AwareDatetime | None, Query(alias="to")] = None,
    source: Annotated[list[EventSource] | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=1000)] = 500,
    order: Literal["asc", "desc"] = "asc",
) -> TimelineOut:
    """Events in the order they happened, or newest first with ?order=desc.

    Filter with ?from=&to= and ?source= (repeatable).
    """
    if start and end and start > end:
        raise HTTPException(status_code=422, detail="'from' must be before 'to'")
    events = get_timeline(
        db, start=start, end=end, sources=source, limit=limit, newest_first=order == "desc"
    )
    return TimelineOut(events=[EventOut.model_validate(e) for e in events], count=len(events))
