import uuid
from datetime import UTC, datetime, timedelta

import pytest

from app.models import Event, Incident
from app.services.incidents import detect_spikes, errors_around, judge
from app.workers.tasks import CHECK_WAITING_KEY, check_incidents, request_incident_check

NOW = datetime(2026, 12, 23, 12, 0, tzinfo=UTC)


def add_errors(db, count, seconds_ago, type="PaymentTimeout", now=NOW):
    db.add_all(
        Event(
            source="error",
            type=type,
            occurred_at=now - timedelta(seconds=seconds_ago),
            external_id=str(uuid.uuid4()),
        )
        for _ in range(count)
    )
    db.commit()


# --- The maths --------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("current", "history", "spike"),
    [
        (5, [0] * 60, True),  # silence, then 5
        (4, [0] * 60, False),  # too few to matter
        (5, [], True),  # no history at all
        (11, [10] * 60, False),  # steady 10: 11 is ordinary variation
        (19, [10] * 60, False),  # limit is 10 + 3 * sqrt(10) = 19.5
        (20, [10] * 60, True),
        (30, [0, 20] * 30, False),  # normally jumpy: limit is 10 + 3 * 10 = 40
        (41, [0, 20] * 30, True),
    ],
)
def test_judge(current, history, spike):
    assert judge(current, history).is_spike is spike


# --- Opening ----------------------------------------------------------------------------


def test_spike_opens_one_incident(db):
    add_errors(db, 3, seconds_ago=40)
    add_errors(db, 9, seconds_ago=10)

    assert detect_spikes(db, NOW) == {"opened": 1, "open": 1}
    incident = db.query(Incident).one()
    assert (incident.status, incident.error_type) == ("open", "PaymentTimeout")
    assert incident.error_count == 12
    assert incident.started_at == NOW - timedelta(seconds=40)


def test_checking_again_updates_the_same_incident(db):
    add_errors(db, 10, seconds_ago=30)
    detect_spikes(db, NOW)
    later = NOW + timedelta(minutes=2)
    add_errors(db, 7, seconds_ago=5, now=later)

    assert detect_spikes(db, later) == {"opened": 0, "open": 1}
    incident = db.query(Incident).one()
    db.refresh(incident)
    assert incident.error_count == 17


def test_normal_level_of_errors_is_not_an_incident(db):
    for minute in range(61):
        add_errors(db, 10, seconds_ago=minute * 60 + 30)
    assert detect_spikes(db, NOW)["opened"] == 0


def test_each_error_type_is_judged_separately(db):
    for minute in range(61):
        add_errors(db, 10, seconds_ago=minute * 60 + 30, type="NotFound")
    add_errors(db, 8, seconds_ago=20)
    detect_spikes(db, NOW)
    assert [i.error_type for i in db.query(Incident)] == ["PaymentTimeout"]


def test_many_deploys_are_not_a_spike(db):
    db.add_all(
        Event(source="deploy", type="deploy_success", occurred_at=NOW, external_id=str(i))
        for i in range(20)
    )
    db.commit()
    assert detect_spikes(db, NOW)["opened"] == 0


# --- Resolving --------------------------------------------------------------------------


def test_incident_resolves_after_five_quiet_minutes(db):
    add_errors(db, 10, seconds_ago=0)
    detect_spikes(db, NOW)

    assert detect_spikes(db, NOW + timedelta(minutes=4, seconds=59))["open"] == 1
    assert detect_spikes(db, NOW + timedelta(minutes=5))["open"] == 0
    incident = db.query(Incident).one()
    db.refresh(incident)
    assert incident.status == "resolved"
    assert incident.resolved_at == NOW + timedelta(minutes=5)


def test_second_outage_is_caught_even_soon_after_a_big_one(db):
    """The first outage must not count as normal, or it would hide the second."""
    add_errors(db, 500, seconds_ago=10)
    detect_spikes(db, NOW)
    detect_spikes(db, NOW + timedelta(minutes=6))
    later = NOW + timedelta(minutes=20)
    add_errors(db, 6, seconds_ago=10, now=later)

    assert detect_spikes(db, later) == {"opened": 1, "open": 1}
    assert db.query(Incident).count() == 2


# --- Jobs and API -----------------------------------------------------------------------


def post_error(client, n):
    return client.post(
        "/events",
        json={
            "source": "error",
            "type": "PaymentTimeout",
            "occurred_at": datetime.now(UTC).isoformat(),
            "external_id": f"err-{n}",
        },
    )


def test_errors_sent_to_the_api_open_an_incident(client, db):
    for n in range(4):
        post_error(client, n)
    assert client.get("/incidents").json()["count"] == 0
    for n in range(4, 8):
        post_error(client, n)

    body = client.get("/incidents").json()
    assert body["count"] == 1
    assert body["incidents"][0]["error_count"] == 8
    one = client.get(f"/incidents/{body['incidents'][0]['id']}")
    assert one.json() == body["incidents"][0]


def test_unknown_incident_is_404(client, db):
    assert client.get(f"/incidents/{uuid.uuid4()}").status_code == 404


def test_only_one_check_waits_at_a_time(queue, monkeypatch):
    queued = []
    monkeypatch.setattr(queue, "enqueue", lambda job: queued.append(job))
    for _ in range(100):
        request_incident_check(queue)
    assert queued == [check_incidents]


def test_open_incident_books_exactly_one_follow_up(queue, db):
    add_errors(db, 10, seconds_ago=5, now=datetime.now(UTC))
    check_incidents()
    check_incidents()
    # Two only if the clock ticked over to the next minute between the two calls.
    assert len(queue.scheduled_job_registry) in (1, 2)
    assert not queue.connection.exists(CHECK_WAITING_KEY)


def test_nothing_is_booked_when_all_is_quiet(queue, db):
    check_incidents()
    assert len(queue.scheduled_job_registry) == 0


def test_error_is_still_saved_when_the_queue_is_down(client, db, queue, monkeypatch):
    from redis.exceptions import ConnectionError as RedisConnectionError

    def down(*args, **kwargs):
        raise RedisConnectionError("Redis is down")

    monkeypatch.setattr(queue.connection, "set", down)
    assert post_error(client, 1).status_code == 201
    assert db.query(Event).count() == 1


def test_events_in_the_same_second_keep_the_order_they_arrived(client, db):
    for external_id in ("created", "started", "finished"):
        client.post(
            "/events",
            json={
                "source": "deploy",
                "type": "deploy",
                "occurred_at": "2026-12-22T17:39:14Z",
                "external_id": external_id,
            },
        )
    ids = [e["external_id"] for e in client.get("/timeline").json()["events"]]
    assert ids == ["created", "started", "finished"]


# --- Chart ------------------------------------------------------------------------------


def chart(db, now):
    incident = db.query(Incident).one()
    db.refresh(incident)
    return errors_around(db, incident, now)


def test_chart_lines_up_with_the_start_of_the_incident(db):
    add_errors(db, 2, seconds_ago=600)
    add_errors(db, 9, seconds_ago=30)
    add_errors(db, 50, seconds_ago=30, type="Other")
    detect_spikes(db, NOW)
    db.query(Incident).filter_by(error_type="Other").delete()
    db.commit()

    size, buckets, first = chart(db, NOW + timedelta(minutes=30))
    assert size == 1
    assert len(buckets) == 20  # 15 minutes before, 5 after
    assert buckets[15] == (NOW - timedelta(seconds=30), 9)
    assert sum(count for _, count in buckets) == 11
    assert first.occurred_at == NOW - timedelta(seconds=30)


def test_chart_of_a_long_incident_uses_wider_buckets_and_loses_nothing(db):
    for minute in range(300):
        add_errors(db, 1, seconds_ago=0, now=NOW + timedelta(minutes=minute))
    add_errors(db, 9, seconds_ago=0)
    detect_spikes(db, NOW)
    end = NOW + timedelta(minutes=299)
    detect_spikes(db, end)

    size, buckets, _ = chart(db, end)
    assert size > 1
    assert len(buckets) <= 92
    assert sum(count for _, count in buckets) == 309


def test_chart_endpoint(client, db):
    for n in range(6):
        post_error(client, n)
    incident_id = client.get("/incidents").json()["incidents"][0]["id"]
    body = client.get(f"/incidents/{incident_id}/errors").json()
    assert sum(b["errors"] for b in body["buckets"]) == 6
    assert body["example"]["external_id"] == "err-0"
    assert client.get(f"/incidents/{uuid.uuid4()}/errors").status_code == 404
