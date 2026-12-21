"""Jobs the RQ worker runs. Each takes plain JSON-friendly arguments, because the job
and its arguments are stored in Redis between the API putting it there and the worker
picking it up."""

from typing import Any

from app.db import SessionLocal
from app.schemas import EventIn
from app.services.events import ingest_event


def save_events(events: list[dict[str, Any]]) -> dict[str, int]:
    """Save a batch of already-converted events. Safe to run twice: repeats are skipped."""
    created = 0
    with SessionLocal() as db:
        for raw in events:
            _, was_created = ingest_event(db, EventIn.model_validate(raw))
            created += was_created
    return {"received": len(events), "created": created}
