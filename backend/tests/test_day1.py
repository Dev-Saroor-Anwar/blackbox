from datetime import UTC, datetime

import pytest
from sqlalchemy.exc import IntegrityError

from app.models import Event


def test_health_reports_database_up(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "up"}


def test_event_is_saved_with_received_at(db):
    event = Event(
        source="github",
        type="commit",
        occurred_at=datetime(2026, 12, 19, 10, 30, tzinfo=UTC),
        external_id="abc123",
        payload={"message": "refactor payment API", "files": ["payment.py"]},
    )
    db.add(event)
    db.commit()

    saved = db.get(Event, event.id)
    assert saved.payload["files"] == ["payment.py"]
    assert saved.received_at is not None


def test_same_event_from_same_source_is_rejected(db):
    when = datetime(2026, 12, 19, 10, 30, tzinfo=UTC)
    db.add(Event(source="github", type="commit", occurred_at=when, external_id="dup-1"))
    db.commit()

    db.add(Event(source="github", type="commit", occurred_at=when, external_id="dup-1"))
    with pytest.raises(IntegrityError):
        db.commit()
