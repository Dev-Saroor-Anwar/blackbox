"""The Redis job queue.

Slow work (saving to the database, and later spike detection and scoring) runs in a
separate worker process, so endpoints like the GitHub webhook can answer straight away.
Start a worker with:  rq worker events --url $REDIS_URL
(On Windows run it through Docker: `docker compose up -d worker`.)
"""

from functools import lru_cache

from redis import Redis
from rq import Queue

from app.config import get_settings

EVENTS_QUEUE = "events"


@lru_cache
def get_redis() -> Redis:
    return Redis.from_url(get_settings().redis_url)


def get_queue() -> Queue:
    """FastAPI dependency for the events queue (tests swap in an in-memory one)."""
    return Queue(EVENTS_QUEUE, connection=get_redis())
