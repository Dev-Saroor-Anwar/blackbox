from app.models import Event


def make_event(**overrides):
    event = {
        "source": "github",
        "type": "commit",
        "occurred_at": "2026-12-19T10:30:00Z",
        "external_id": "abc123",
        "payload": {"message": "refactor payment API", "files": ["payment.py"]},
    }
    event.update(overrides)
    return event


# --- POST /events -----------------------------------------------------------------------


def test_new_event_is_created(client, db):
    response = client.post("/events", json=make_event())

    assert response.status_code == 201
    body = response.json()
    assert body["source"] == "github"
    assert body["payload"]["files"] == ["payment.py"]
    assert body["received_at"] is not None
    # Times always come back in UTC, whatever timezone the server is in.
    assert body["occurred_at"] == "2026-12-19T10:30:00Z"


def test_sending_the_same_event_twice_stores_it_once(client, db):
    first = client.post("/events", json=make_event())
    second = client.post("/events", json=make_event())

    assert first.status_code == 201
    assert second.status_code == 200
    assert second.json()["id"] == first.json()["id"]
    assert db.query(Event).count() == 1


def test_same_external_id_from_different_sources_are_different_events(client, db):
    client.post("/events", json=make_event(source="github", external_id="42"))
    response = client.post("/events", json=make_event(source="ci", external_id="42"))

    assert response.status_code == 201
    assert db.query(Event).count() == 2


def test_time_without_timezone_is_rejected(client, db):
    response = client.post("/events", json=make_event(occurred_at="2026-12-19T10:30:00"))
    assert response.status_code == 422


def test_unknown_source_is_rejected(client, db):
    response = client.post("/events", json=make_event(source="twitter"))
    assert response.status_code == 422


# --- GET /timeline ----------------------------------------------------------------------


def test_timeline_is_ordered_by_when_events_happened_not_when_received(client, db):
    # Sent out of order on purpose: the deploy arrives before the commit it shipped.
    client.post(
        "/events",
        json=make_event(
            external_id="d1", source="deploy", type="deploy", occurred_at="2026-12-19T10:45:00Z"
        ),
    )
    client.post("/events", json=make_event(external_id="c1", occurred_at="2026-12-19T10:30:00Z"))
    client.post(
        "/events",
        json=make_event(
            external_id="e1", source="error", type="error", occurred_at="2026-12-19T10:47:00Z"
        ),
    )

    response = client.get("/timeline")

    assert response.status_code == 200
    ids = [e["external_id"] for e in response.json()["events"]]
    assert ids == ["c1", "d1", "e1"]
    assert response.json()["count"] == 3


def test_timeline_filters_by_time_window(client, db):
    for i, time in enumerate(["09:00", "10:00", "11:00", "12:00"]):
        client.post(
            "/events", json=make_event(external_id=f"c{i}", occurred_at=f"2026-12-19T{time}:00Z")
        )

    response = client.get(
        "/timeline", params={"from": "2026-12-19T10:00:00Z", "to": "2026-12-19T11:00:00Z"}
    )

    ids = [e["external_id"] for e in response.json()["events"]]
    assert ids == ["c1", "c2"]


def test_timeline_filters_by_source(client, db):
    client.post("/events", json=make_event(external_id="c1", source="github"))
    client.post("/events", json=make_event(external_id="d1", source="deploy", type="deploy"))
    client.post("/events", json=make_event(external_id="e1", source="error", type="error"))

    response = client.get("/timeline", params={"source": ["deploy", "error"]})

    sources = sorted(e["source"] for e in response.json()["events"])
    assert sources == ["deploy", "error"]


def test_timeline_rejects_from_after_to(client, db):
    response = client.get(
        "/timeline", params={"from": "2026-12-19T12:00:00Z", "to": "2026-12-19T10:00:00Z"}
    )
    assert response.status_code == 422


def test_timeline_respects_limit(client, db):
    for i in range(5):
        client.post("/events", json=make_event(external_id=f"c{i}"))

    response = client.get("/timeline", params={"limit": 2})

    assert response.json()["count"] == 2


def test_newest_first_returns_the_latest_events_when_there_are_too_many(client, db):
    for minute in range(5):
        client.post(
            "/events",
            json=make_event(external_id=f"c{minute}", occurred_at=f"2026-12-19T10:0{minute}:00Z"),
        )
    body = client.get("/timeline", params={"order": "desc", "limit": 2}).json()
    assert [e["external_id"] for e in body["events"]] == ["c4", "c3"]
