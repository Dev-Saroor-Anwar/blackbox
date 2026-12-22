import httpx
import pytest
from fastapi.testclient import TestClient

from app import blackbox, releases
from app.config import get_settings
from app.main import app


@pytest.fixture(autouse=True)
def clean_state(monkeypatch):
    """Each test starts on the good release, with no key and in development."""
    monkeypatch.setattr(
        releases, "_current", releases.Release(sha="initial", bad=False, message="")
    )
    monkeypatch.setattr(get_settings(), "blackbox_api_key", "")
    monkeypatch.setattr(get_settings(), "environment", "development")


@pytest.fixture
def sent(monkeypatch):
    """Collects what would be sent to Blackbox, without a network."""
    events = []

    def fake_post(url, json, **kwargs):
        events.append(json)
        return httpx.Response(201, request=httpx.Request("POST", url))

    monkeypatch.setattr(blackbox.httpx, "post", fake_post)
    return events


@pytest.fixture
def client(sent):
    return TestClient(app)


def test_good_release_takes_payment_and_reports_nothing(client, sent):
    response = client.post("/checkout", json={"product": "mug", "quantity": 2})
    assert response.status_code == 200
    assert response.json()["total"] == 598
    assert sent == []


def test_bad_release_reports_commit_then_deploy(client, sent):
    response = client.post("/release", json={"bad": True})
    assert response.json()["reported_to_blackbox"] is True
    assert [e["type"] for e in sent] == ["commit", "deploy_success"]
    assert sent[0]["payload"]["sha"] == sent[1]["payload"]["sha"] == response.json()["sha"]
    assert sent[0]["occurred_at"] < sent[1]["occurred_at"]


def test_bad_release_breaks_checkout_and_names_the_guilty_file(client, sent):
    sha = client.post("/release", json={"bad": True}).json()["sha"]
    response = client.post("/checkout", json={"product": "mug"})

    assert response.status_code == 502
    error = sent[-1]
    assert (error["source"], error["type"]) == ("error", "PaymentTimeout")
    assert error["payload"]["files"] == ["shoplite/app/payment.py", "shoplite/app/main.py"]
    assert error["payload"]["sha"] == sha
    # The first file is the one the bad commit changed: that's how they get linked.
    assert error["payload"]["files"][0] in sent[0]["payload"]["files"]


def test_each_error_is_a_separate_event(client, sent):
    client.post("/release", json={"bad": True})
    for _ in range(3):
        client.post("/checkout", json={"product": "mug"})
    assert len({e["external_id"] for e in sent if e["source"] == "error"}) == 3


def test_going_back_to_good_fixes_checkout(client, sent):
    client.post("/release", json={"bad": True})
    client.post("/release", json={"bad": False})
    assert client.post("/checkout", json={"product": "mug"}).status_code == 200


def test_shop_keeps_working_when_blackbox_is_down(client, monkeypatch):
    def unreachable(*args, **kwargs):
        raise httpx.ConnectError("no route")

    monkeypatch.setattr(blackbox.httpx, "post", unreachable)
    assert client.post("/release", json={"bad": True}).json()["reported_to_blackbox"] is False
    assert client.post("/checkout", json={"product": "mug"}).status_code == 502


def test_switching_release_needs_the_key(client, sent, monkeypatch):
    monkeypatch.setattr(get_settings(), "blackbox_api_key", "right-key")
    assert client.post("/release", json={"bad": True}).status_code == 401
    ok = client.post("/release", json={"bad": True}, headers={"X-API-Key": "right-key"})
    assert ok.status_code == 200


def test_production_without_a_key_refuses_to_switch(client, sent, monkeypatch):
    monkeypatch.setattr(get_settings(), "environment", "production")
    assert client.post("/release", json={"bad": True}).status_code == 401


def test_unknown_product_and_silly_quantity_are_rejected(client):
    assert client.post("/checkout", json={"product": "yacht"}).status_code == 404
    assert client.post("/checkout", json={"product": "mug", "quantity": 0}).status_code == 422
