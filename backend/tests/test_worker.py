from app.models import Event
from app.workers.tasks import save_events

COMMIT = {
    "source": "github",
    "type": "commit",
    "occurred_at": "2026-12-21T15:00:00Z",
    "external_id": "a1b2c3",
    "payload": {"files": ["payment.py"]},
}


def test_worker_saves_events(db):
    result = save_events([COMMIT, {**COMMIT, "external_id": "d4e5f6"}])

    assert result == {"received": 2, "created": 2}
    assert db.query(Event).count() == 2


def test_running_the_same_job_twice_is_safe(db):
    save_events([COMMIT])
    result = save_events([COMMIT])

    assert result == {"received": 1, "created": 0}
    assert db.query(Event).count() == 1
