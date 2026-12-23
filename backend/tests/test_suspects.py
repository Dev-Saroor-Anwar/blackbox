import uuid
from datetime import UTC, datetime, timedelta

import pytest

from app.models import Event, Incident
from app.services.incidents import detect_spikes
from app.services.suspects import WEIGHTS, _is_harmless, _same_file, find_suspects

NOW = datetime(2026, 12, 23, 12, 0, tzinfo=UTC)
PAYMENT = "shop/app/payment.py"


def ago(minutes):
    return NOW - timedelta(minutes=minutes)


@pytest.fixture
def world(db):
    """Helpers to describe what happened before an incident that starts at NOW."""

    class World:
        def commit(self, sha, minutes, files, repo="me/shop", branch="main", message=None):
            payload = {"sha": sha, "message": message or sha, "files": files}
            payload |= {"repo": repo, "branch": branch, "author": "Riya"}
            self._add("github", "commit", ago(minutes), sha, payload)

        def deploy(self, sha, minutes, type="deploy_success"):
            self._add("deploy", type, ago(minutes), str(uuid.uuid4()), {"sha": sha})

        def errors(self, files=(PAYMENT, "shop/app/main.py"), sha=None, count=6):
            for _ in range(count):
                payload = {"files": list(files), "sha": sha}
                self._add("error", "PaymentTimeout", NOW, str(uuid.uuid4()), payload)

        def _add(self, source, type, when, external_id, payload):
            db.add(
                Event(
                    source=source,
                    type=type,
                    occurred_at=when,
                    external_id=external_id,
                    payload=payload,
                )
            )

        def suspects(self):
            db.commit()
            detect_spikes(db, NOW)
            return find_suspects(db, db.query(Incident).one())

    return World()


def test_weights_add_up_to_one():
    assert sum(WEIGHTS.values()) == pytest.approx(1)


def test_guilty_commit_beats_newer_innocent_ones(world):
    world.commit("guilty", 12, [PAYMENT], message="Reduce timeout\n\nlong text")
    world.deploy("guilty", 10)
    world.commit("readme", 4, ["README.md"])
    world.deploy("readme", 3)
    world.commit("styles", 2, ["shop/app/styles.css"])
    world.deploy("styles", 1)
    world.errors()

    suspects = world.suspects()
    first = suspects[0]
    assert first.sha == "guilty"
    assert first.title == "Reduce timeout"
    assert first.author == "Riya"
    assert first.score > suspects[1].score + 10
    assert first.reasons[:2] == [
        f"Changed {PAYMENT}, where the error was raised",
        "Went live 10 minutes before the errors started",
    ]


def test_same_file_changed_twice_blames_the_recent_change(world):
    world.commit("old", 61, [PAYMENT])
    world.deploy("old", 60)
    world.commit("new", 3, [PAYMENT])
    world.deploy("new", 2)
    world.errors(sha="new")

    suspects = world.suspects()
    assert [s.sha for s in suspects] == ["new", "old"]
    assert suspects[0].score >= 90
    assert "The failing app was running exactly this version" in suspects[0].reasons


def test_commit_that_never_went_live_ranks_below_one_that_did(world):
    world.commit("live", 6, [PAYMENT])
    world.deploy("live", 5)
    world.commit("waiting", 5, [PAYMENT], branch="feature")
    world.errors()

    suspects = world.suspects()
    assert [s.sha for s in suspects] == ["live", "waiting"]
    assert suspects[1].deployed_at is None
    assert "Wasn't deployed before the errors started" in suspects[1].reasons


def test_failed_deploy_does_not_count_as_live(world):
    world.commit("live", 30, ["shop/app/other.py"])
    world.deploy("live", 29)
    world.commit("failed", 5, [PAYMENT])
    world.deploy("failed", 4, type="deploy_failure")
    world.errors()
    assert next(s for s in world.suspects() if s.sha == "failed").deployed_at is None


def test_deploy_ships_every_commit_in_the_push(world):
    """Only the last commit is named by the deploy, but the first one is the cause."""
    world.commit("first", 9, [PAYMENT])
    world.commit("last", 8, ["shop/app/other.py"])
    world.deploy("last", 5)
    world.errors(sha="last")

    first = world.suspects()[0]
    assert first.sha == "first"
    assert first.deployed_at == ago(5)


def test_commit_in_another_repo_is_not_shipped_by_this_deploy(world):
    world.commit("other-repo", 9, [PAYMENT], repo="me/website")
    world.commit("shop", 8, ["shop/app/other.py"])
    world.deploy("shop", 5)
    world.errors()
    assert next(s for s in world.suspects() if s.sha == "other-repo").deployed_at is None


def test_old_commit_deployed_just_now_is_a_suspect(world):
    world.commit("last-week", 60 * 24 * 7, [PAYMENT])
    world.deploy("last-week", 2)
    world.errors()
    assert world.suspects()[0].sha == "last-week"


def test_changes_outside_the_window_are_left_out(world):
    world.commit("too-old", 180, [PAYMENT])
    world.deploy("too-old", 121)
    world.commit("afterwards", -0.5, [PAYMENT])
    world.errors()
    assert world.suspects() == []


def test_deploy_reported_moments_after_the_first_error_still_counts(world):
    world.commit("guilty", 1, [PAYMENT])
    world.deploy("guilty", -0.5)
    world.errors()
    assert world.suspects()[0].deployed_at == ago(-0.5)


def test_deploy_of_an_unknown_commit_is_a_suspect_with_honest_reasons(world):
    world.deploy("abcdef1234", 2)
    world.errors()
    suspect = world.suspects()[0]
    assert (suspect.kind, suspect.title) == ("deploy", "Deploy of abcdef1")
    assert suspect.score < 60
    assert "We don't know which files it changed" in suspect.reasons


def test_odd_payloads_do_not_crash(world):
    world.commit("odd", 2, "payment.py")
    world.errors(files=())
    assert world.suspects()[0].sha == "odd"


def test_suspects_are_saved_and_returned_by_the_api(client, db, world):
    world.commit("guilty", 3, [PAYMENT])
    world.deploy("guilty", 2)
    world.errors()
    world.suspects()

    incident = client.get("/incidents").json()["incidents"][0]
    assert incident["suspects"][0]["sha"] == "guilty"
    timeline = {e["id"] for e in client.get("/timeline").json()["events"]}
    assert incident["suspects"][0]["event_id"] in timeline


@pytest.mark.parametrize(
    ("changed", "seen", "same"),
    [
        ("app/payment.py", "app/payment.py", True),
        ("app/payment.py", "/srv/shop/app/payment.py", True),
        ("shop/app/payment.py", "app\\payment.py", True),
        ("app/payment.py", "app/old_payment.py", False),
        ("app/main.py", "main.py", False),
        ("a/app/main.py", "b/app/main.py", False),
    ],
)
def test_same_file(changed, seen, same):
    assert _same_file(changed, seen) is same


@pytest.mark.parametrize(
    ("file", "harmless"),
    [
        ("README.md", True),
        ("backend/tests/test_x.py", True),
        ("requirements.txt", False),
        ("app/latest.py", False),
        ("app/payment.py", False),
    ],
)
def test_is_harmless(file, harmless):
    assert _is_harmless(file) is harmless


def test_a_demo_commit_is_marked_as_simulated(world):
    world.commit("real", 3, [PAYMENT])
    world._add("github", "commit", ago(2), "made-up", {"sha": "made-up", "demo": True})
    world.errors()
    assert {s.sha: s.simulated for s in world.suspects()} == {"real": False, "made-up": True}
