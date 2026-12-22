import pytest

from app.config import get_settings
from app.models import Event

EVENT = {
    "source": "error",
    "type": "PaymentTimeout",
    "occurred_at": "2026-12-22T10:00:00Z",
    "external_id": "e1",
}


@pytest.fixture
def api_key(monkeypatch):
    monkeypatch.setattr(get_settings(), "blackbox_api_key", "right-key")


def test_correct_key_is_accepted(client, db, api_key):
    response = client.post("/events", json=EVENT, headers={"X-API-Key": "right-key"})
    assert response.status_code == 201


@pytest.mark.parametrize("headers", [{}, {"X-API-Key": "wrong"}, {"X-API-Key": b"\xe9"}])
def test_missing_or_wrong_key_is_rejected(client, db, api_key, headers):
    assert client.post("/events", json=EVENT, headers=headers).status_code == 401
    assert db.query(Event).count() == 0


def test_production_without_a_key_refuses_writes(client, db, monkeypatch):
    monkeypatch.setattr(get_settings(), "environment", "production")
    assert client.post("/events", json=EVENT).status_code == 503
    assert db.query(Event).count() == 0


def test_timeline_stays_public(client, db, api_key):
    assert client.get("/timeline").status_code == 200
