"""Jobs the RQ worker runs. Each takes plain JSON-friendly arguments, because the job
and its arguments are stored in Redis between the API putting it there and the worker
picking it up."""

import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from redis.exceptions import RedisError
from rq import Queue
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import DEMO_PROJECT_ID
from app.queue import get_queue
from app.schemas import EventIn
from app.services.events import ingest_event
from app.services.incidents import detect_spikes
from app.services.projects import Repo, connect_repo, disconnect_installation, disconnect_repos

logger = logging.getLogger(__name__)

# Present in Redis while a check is waiting to run.
CHECK_WAITING_KEY = "blackbox:incident-check-waiting"


def save_events(events: list[dict[str, Any]]) -> dict[str, int]:
    """Save already-converted events of the demo. Safe to run twice: repeats are skipped."""
    with SessionLocal() as db:
        return _save(db, DEMO_PROJECT_ID, events)


def save_repo_events(repo: dict[str, Any], events: list[dict[str, Any]]) -> dict[str, int]:
    """Save events that our GitHub App received from someone's repository."""
    with SessionLocal() as db:
        return _save(db, connect_repo(db, Repo(**repo)), events)


def update_installation(
    installation_id: int, added: list[dict[str, Any]], removed: list[int], deleted: bool
) -> None:
    """Someone installed our GitHub App, changed its repositories, or removed it."""
    with SessionLocal() as db:
        for repo in added:
            connect_repo(db, Repo(**repo))
        if removed:
            disconnect_repos(db, installation_id, removed)
        if deleted:
            disconnect_installation(db, installation_id)


def _save(db: Session, project_id: uuid.UUID, events: list[dict[str, Any]]) -> dict[str, int]:
    created = 0
    for raw in events:
        _, was_created = ingest_event(db, project_id, EventIn.model_validate(raw))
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
