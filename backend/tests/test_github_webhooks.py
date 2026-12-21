import hashlib
import hmac
import json

from app.config import get_settings
from app.integrations.github import is_valid_signature
from app.models import Event

SECRET = "test-secret"
REPO = {"full_name": "Dev-Saroor-Anwar/shoplite"}


def send(client, event_name, payload, secret=SECRET, signature=None):
    """Post a webhook the way GitHub does: raw JSON body + signature header."""
    body = json.dumps(payload).encode()
    if signature is None:
        signature = "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    headers = {"X-GitHub-Event": event_name, "Content-Type": "application/json"}
    if signature:
        headers["X-Hub-Signature-256"] = signature
    return client.post("/webhooks/github", content=body, headers=headers)


def push_payload():
    return {
        "ref": "refs/heads/main",
        "repository": REPO,
        "commits": [
            {
                "id": "a1b2c3",
                "message": "refactor payment API",
                "timestamp": "2026-12-21T20:30:00+05:30",
                "url": "https://github.com/Dev-Saroor-Anwar/shoplite/commit/a1b2c3",
                "author": {"name": "Riya"},
                "added": ["payment/retry.py"],
                "modified": ["payment/payment.py"],
                "removed": [],
            },
            {
                "id": "d4e5f6",
                "message": "fix typo in README",
                "timestamp": "2026-12-21T20:32:00+05:30",
                "url": "https://github.com/Dev-Saroor-Anwar/shoplite/commit/d4e5f6",
                "author": {"name": "Sam"},
                "added": [],
                "modified": ["README.md"],
                "removed": [],
            },
        ],
    }


def workflow_run_payload(action="completed", conclusion="failure", attempt=1):
    return {
        "action": action,
        "repository": REPO,
        "workflow_run": {
            "id": 987,
            "run_attempt": attempt,
            "name": "CI",
            "conclusion": conclusion if action == "completed" else None,
            "head_sha": "a1b2c3",
            "head_branch": "main",
            "html_url": "https://github.com/Dev-Saroor-Anwar/shoplite/actions/runs/987",
            "updated_at": "2026-12-21T15:05:00Z",
        },
    }


def deployment_status_payload(state="success"):
    return {
        "repository": REPO,
        "deployment": {"id": 55, "sha": "a1b2c3", "environment": "production"},
        "deployment_status": {
            "id": 7001,
            "state": state,
            "environment": "production",
            "environment_url": "https://shoplite.example.com",
            "created_at": "2026-12-21T15:10:00Z",
        },
    }


# --- Signature checks -------------------------------------------------------------------


def test_signature_helper():
    body = b'{"hello": "world"}'
    good = "sha256=" + hmac.new(b"s3cret", body, hashlib.sha256).hexdigest()
    assert is_valid_signature("s3cret", body, good)
    assert not is_valid_signature("wrong", body, good)
    assert not is_valid_signature("s3cret", body + b" ", good)  # body was tampered with
    assert not is_valid_signature("s3cret", body, None)
    assert not is_valid_signature("s3cret", body, "sha1=abc")
    assert not is_valid_signature("", body, good)


def test_wrong_secret_is_rejected_and_nothing_is_saved(client, db):
    response = send(client, "push", push_payload(), secret="not-the-secret")
    assert response.status_code == 401
    assert db.query(Event).count() == 0


def test_missing_signature_is_rejected(client, db):
    response = send(client, "push", push_payload(), signature="")
    assert response.status_code == 401


def test_webhook_refuses_everything_when_secret_not_configured(client, db, monkeypatch):
    monkeypatch.setattr(get_settings(), "github_webhook_secret", "")
    response = send(client, "push", push_payload())
    assert response.status_code == 503


# --- Event types ------------------------------------------------------------------------


def test_ping_answers_pong(client, db):
    response = send(client, "ping", {"zen": "Keep it logically awesome."})
    assert response.status_code == 200
    assert response.json() == {"status": "pong"}


def test_push_saves_one_commit_event_per_commit_with_changed_files(client, db):
    response = send(client, "push", push_payload())

    assert response.status_code == 200
    assert response.json()["created"] == 2

    events = client.get("/timeline").json()["events"]
    first = events[0]
    assert first["source"] == "github"
    assert first["type"] == "commit"
    assert first["external_id"] == "a1b2c3"
    assert first["occurred_at"] == "2026-12-21T15:00:00Z"  # converted to UTC
    assert first["payload"]["files"] == ["payment/payment.py", "payment/retry.py"]
    assert first["payload"]["branch"] == "main"
    assert first["payload"]["author"] == "Riya"


def test_redelivered_push_does_not_duplicate_commits(client, db):
    send(client, "push", push_payload())
    response = send(client, "push", push_payload())

    assert response.json()["received"] == 2
    assert response.json()["created"] == 0
    assert db.query(Event).count() == 2


def test_finished_ci_run_becomes_a_ci_event(client, db):
    response = send(client, "workflow_run", workflow_run_payload(conclusion="failure"))

    assert response.json()["created"] == 1
    event = client.get("/timeline").json()["events"][0]
    assert event["source"] == "ci"
    assert event["type"] == "ci_failure"
    assert event["payload"]["sha"] == "a1b2c3"


def test_ci_run_that_has_not_finished_is_skipped(client, db):
    response = send(client, "workflow_run", workflow_run_payload(action="requested"))
    assert response.json()["created"] == 0


def test_rerun_of_ci_is_a_new_event(client, db):
    send(client, "workflow_run", workflow_run_payload(conclusion="failure", attempt=1))
    response = send(client, "workflow_run", workflow_run_payload(conclusion="success", attempt=2))
    assert response.json()["created"] == 1
    assert db.query(Event).count() == 2


def test_deployment_status_becomes_a_deploy_event(client, db):
    response = send(client, "deployment_status", deployment_status_payload("success"))

    assert response.json()["created"] == 1
    event = client.get("/timeline").json()["events"][0]
    assert event["source"] == "deploy"
    assert event["type"] == "deploy_success"
    assert event["payload"]["environment"] == "production"
    assert event["payload"]["sha"] == "a1b2c3"


def test_unsupported_event_is_acknowledged_but_ignored(client, db):
    response = send(client, "star", {"action": "created", "repository": REPO})
    assert response.status_code == 200
    assert response.json()["status"] == "ignored"
    assert db.query(Event).count() == 0


def test_malformed_payload_gives_a_clear_error(client, db):
    response = send(client, "workflow_run", {"action": "completed"})  # no workflow_run
    assert response.status_code == 422
