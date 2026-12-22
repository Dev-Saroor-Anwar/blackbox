"""Jobs the RQ worker runs. Each takes plain JSON-friendly arguments, because the job
and its arguments are stored in Redis between the API putting it there and the worker
picking it up."""

import logging
from datetime import UTC, datetime, timedelta
from typing import Any

from redis.exceptions import RedisError
from rq import Queue

from app.db import SessionLocal
from app.queue import get_queue
from app.schemas import EventIn
from app.services.events import ingest_event
from app.services.incidents import detect_spikes

logger = logging.getLogger(__name__)

# Present in Redis while a check is waiting to run.
CHECK_WAITING_KEY = "blackbox:incident-check-waiting"


def save_events(events: list[dict[str, Any]]) -> dict[str, int]:
    """Save a batch of already-converted events. Safe to run twice: repeats are skipped."""
    created = 0
    with SessionLocal() as db:
        for raw in events:
            _, was_created = ingest_event(db, EventIn.model_validate(raw))
            created += was_created
    return {"received": len(events), "created": created}


def request_incident_check(queue: Queue) -> None:
    """Ask the worker to look for spikes. Called for every error received.

    During an outage thousands of errors arrive, but one check covers them all. So a check
    is only queued if none is waiting already. The check removes the marker *before* it
    reads the database, so an error saved after that always gets a check of its own.
    """
    try:
        # Expires by itself, in case a queued check is ever lost.
        if queue.connection.set(CHECK_WAITING_KEY, "1", nx=True, ex=60):
            queue.enqueue(check_incidents)
    except RedisError:
        # The error event itself is already saved; the next error asks again.
        logger.warning("Could not queue an incident check", exc_info=True)


def check_incidents() -> dict[str, int]:
    """Open, update and resolve incidents.

    While any incident is open this also books another check for the next minute, so it is
    resolved once errors stop. When all is quiet nothing runs, and the database can sleep.
    """
    queue = get_queue()
    queue.connection.delete(CHECK_WAITING_KEY)
    now = datetime.now(UTC)
    with SessionLocal() as db:
        result = detect_spikes(db, now)
    if result["open"]:
        next_minute = now.replace(second=0, microsecond=0) + timedelta(minutes=1)
        # Naming the job after its minute means there is never more than one per minute.
        queue.enqueue_at(
            next_minute, check_incidents, job_id=f"incident-check-{next_minute:%Y%m%d%H%M}"
        )
    return result
