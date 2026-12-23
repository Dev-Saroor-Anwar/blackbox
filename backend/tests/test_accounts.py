"""Logging in, and above all: nobody sees a repository that isn't theirs."""

import hashlib
import hmac
import json
import uuid
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.integrations import github_login
from app.main import app
from app.models import DEMO_PROJECT_ID, Event, Incident, LoginSession, Project, User
from app.services import sessions
from app.services.incidents import detect_spikes
from app.services.projects import Repo, save_login

NOW = datetime(2026, 12, 23, 12, 0, tzinfo=UTC)


def browser(token=None):
    client = TestClient(app, base_url="https://blackbox.test", follow_redirects=False)
    if token:
        client.cookies.set("blackbox_session", token)
    return client


def repo(number, name, private=True, installation=1):
    return Repo(number, name, private, installation)


@pytest.fixture
def people(client, db):
    """Riya has a private repo with an incident. Sam has another repo. Both are logged in."""

    class People:
        riya_id = save_login(db, 1, "riya", None, [repo(100, "riya/secret-shop")])
        sam_id = save_login(db, 2, "sam", None, [repo(200, "sam/blog", installation=2)])
        riya = browser(sessions.start_session(db, riya_id))
        sam = browser(sessions.start_session(db, sam_id))
        visitor = browser()
        project = db.query(Project).filter_by(github_repo_id=100).one()

    for i in range(8):
        db.add(
            Event(
                project_id=People.project.id,
                source="error",
                type="SecretError",
                occurred_at=NOW,
                external_id=str(i),
                payload={"message": "confidential"},
            )
        )
    db.commit()
    detect_spikes(db, NOW)
    People.incident = db.query(Incident).one()
    return People


# --- Who sees what ----------------------------------------------------------------------


def test_owner_sees_their_repository(people):
    query = {"project": str(people.project.id)}
    assert people.riya.get("/timeline", params=query).json()["count"] == 8
    assert people.riya.get("/incidents", params=query).json()["count"] == 1
    assert people.riya.get(f"/incidents/{people.incident.id}").status_code == 200
    assert [p["name"] for p in people.riya.get("/projects").json()["projects"]] == [
        "riya/secret-shop"
    ]


@pytest.mark.parametrize("who", ["sam", "visitor"])
def test_nobody_else_can_reach_any_of_it(people, who):
    other = getattr(people, who)
    pid, iid = people.project.id, people.incident.id
    requests = [
        ("GET", f"/timeline?project={pid}"),
        ("GET", f"/incidents?project={pid}"),
        ("GET", f"/projects/current?project={pid}"),
        ("GET", f"/incidents/{iid}"),
        ("GET", f"/incidents/{iid}/errors"),
        ("GET", f"/incidents/{iid}/postmortem"),
        ("POST", f"/incidents/{iid}/postmortem"),
        ("POST", f"/projects/{pid}/key"),
    ]
    for method, path in requests:
        response = other.request(method, path)
        assert response.status_code in (401, 404), path
        assert "confidential" not in response.text
        assert "SecretError" not in response.text


def test_every_route_was_considered():
    """Fails when a route is added, as a reminder to decide who may use it."""
    assert set(app.openapi()["paths"]) == {
        "/health",
        "/me",
        "/auth/login",
        "/auth/callback",
        "/auth/logout",
        "/projects",
        "/projects/current",
        "/projects/{project_id}/key",
        "/events",
        "/timeline",
        "/incidents",
        "/incidents/{incident_id}",
        "/incidents/{incident_id}/errors",
        "/incidents/{incident_id}/postmortem",
        "/webhooks/github",
        "/webhooks/github-app",
    }


def test_private_data_never_appears_in_the_public_demo(people):
    for client in (people.riya, people.sam, people.visitor):
        assert client.get("/timeline").json()["count"] == 0
        assert client.get("/incidents").json()["count"] == 0
        assert client.get("/timeline?project=demo").status_code == 200


@pytest.mark.parametrize("project", ["nonsense", str(uuid.uuid4()), ""])
def test_unknown_project(people, project):
    assert people.sam.get("/timeline", params={"project": project}).status_code == 404


def test_answers_may_not_be_cached(people):
    response = people.riya.get("/timeline", params={"project": str(people.project.id)})
    assert response.headers["cache-control"] == "private, no-store"


def test_same_error_in_two_projects_is_two_separate_incidents(people, db):
    for i in range(6):
        db.add(Event(source="error", type="SecretError", occurred_at=NOW, external_id=str(i)))
    db.commit()
    detect_spikes(db, NOW)
    counts = {i.project_id: i.error_count for i in db.query(Incident)}
    assert counts == {people.project.id: 8, DEMO_PROJECT_ID: 6}


def test_a_commit_in_another_project_is_never_a_suspect(people, db):
    payload = {"sha": "x", "message": "Demo commit", "files": ["a.py"]}
    db.add(Event(source="github", type="commit", occurred_at=NOW, external_id="x", payload=payload))
    db.commit()
    detect_spikes(db, NOW)
    db.refresh(people.incident)
    assert people.incident.suspects == []


def test_private_repositories_are_never_sent_to_the_ai(people, monkeypatch):
    monkeypatch.setattr(get_settings(), "gemini_api_key", "key")
    monkeypatch.setattr("app.integrations.gemini.httpx.post", lambda *a, **k: pytest.fail("sent"))
    report = people.riya.post(f"/incidents/{people.incident.id}/postmortem").json()
    assert (report["written_by"], report["can_rewrite"]) == ("template", False)


# --- Reporting errors with a project's own key ------------------------------------------

ERROR = {
    "source": "error",
    "type": "Oops",
    "occurred_at": "2026-12-23T11:00:00Z",
    "external_id": "new",
}


def test_key_writes_to_its_own_project_only(people, db):
    key = people.riya.post(f"/projects/{people.project.id}/key").json()["key"]
    assert people.visitor.post("/events", json=ERROR, headers={"X-API-Key": key}).status_code == 201
    assert db.query(Event).filter_by(external_id="new").one().project_id == people.project.id
    db.refresh(people.project)
    assert key not in str(vars(people.project))


def test_new_key_replaces_the_old_one(people):
    path = f"/projects/{people.project.id}/key"
    old, new = (people.riya.post(path).json()["key"] for _ in range(2))
    assert people.visitor.post("/events", json=ERROR, headers={"X-API-Key": old}).status_code == 401
    assert people.visitor.post("/events", json=ERROR, headers={"X-API-Key": new}).status_code == 201


def test_wrong_key_is_refused_even_in_development(people):
    response = people.visitor.post("/events", json=ERROR, headers={"X-API-Key": "bbx_guess"})
    assert response.status_code == 401


def test_nobody_can_make_a_key_for_the_demo(people):
    assert people.riya.post(f"/projects/{DEMO_PROJECT_ID}/key").status_code == 404


# --- Logging in -------------------------------------------------------------------------


@pytest.fixture
def github(monkeypatch, db):
    """A stand-in for GitHub's side of the login."""

    class FakeGitHub:
        repos = [{"id": 100, "full_name": "riya/shop", "private": True}]
        token_answer = {"access_token": "gh-token"}
        seen = []

        def __call__(self, request):
            self.seen.append(request)
            path = request.url.path
            if path == "/login/oauth/access_token":
                return httpx.Response(200, json=self.token_answer)
            assert request.headers["authorization"] == "Bearer gh-token"
            if path == "/user":
                return httpx.Response(200, json={"id": 1, "login": "riya", "avatar_url": None})
            if path == "/user/installations":
                return httpx.Response(200, json={"installations": [{"id": 7}]})
            assert path == "/user/installations/7/repositories"
            page = int(request.url.params["page"])
            batch = self.repos[(page - 1) * 100 : page * 100]
            return httpx.Response(200, json={"repositories": batch})

    fake = FakeGitHub()
    fake.seen = []
    real = httpx.Client
    monkeypatch.setattr(
        github_login.httpx,
        "Client",
        lambda **kw: real(transport=httpx.MockTransport(fake), **kw),
    )
    return fake


def log_in(client, next="/projects"):
    start = client.get("/auth/login", params={"next": next})
    query = parse_qs(urlparse(start.headers["location"]).query)
    return client.get("/auth/callback", params={"code": "c", "state": query["state"][0]})


def test_whole_login(client, db, github):
    me = browser()
    assert me.get("/me").json() == {"user": None, "login_enabled": True}
    done = log_in(me)

    assert done.headers["location"] == "https://blackbox.test/projects"
    cookie = done.headers["set-cookie"]
    assert all(part in cookie for part in ("HttpOnly", "Secure", "SameSite=lax"))
    assert me.get("/me").json()["user"]["login"] == "riya"
    listed = me.get("/projects").json()
    assert [(p["name"], p["connected"]) for p in listed["projects"]] == [("riya/shop", True)]
    assert listed["install_url"] == "https://github.com/apps/blackbox-test/installations/new"

    me.post("/auth/logout")
    assert me.get("/me").json()["user"] is None
    assert db.query(LoginSession).count() == 0


def test_login_uses_pkce_and_sends_the_secret_only_to_github(client, github):
    me = browser()
    start = me.get("/auth/login")
    query = parse_qs(urlparse(start.headers["location"]).query)
    assert query["redirect_uri"] == ["https://blackbox.test/api/auth/callback"]
    assert query["code_challenge_method"] == ["S256"]
    assert "client-secret" not in start.headers["location"]
    me.get("/auth/callback", params={"code": "c", "state": query["state"][0]})
    sent = parse_qs(github.seen[0].content.decode())
    assert sent["client_secret"] == ["client-secret"]
    assert len(sent["code_verifier"][0]) >= 43


def test_token_from_github_is_not_stored(client, db, github):
    log_in(browser())
    assert "gh-token" not in str([vars(row) for row in (*db.query(User), *db.query(LoginSession))])


def test_session_token_is_stored_only_as_a_hash(client, db, github):
    me = browser()
    log_in(me)
    token = me.cookies["blackbox_session"]
    assert db.query(LoginSession).one().token_hash == hashlib.sha256(token.encode()).hexdigest()


def test_losing_access_on_github_removes_it_here_at_the_next_login(client, db, github):
    me = browser()
    log_in(me)
    project_id = me.get("/projects").json()["projects"][0]["id"]
    github.repos = []
    log_in(me)
    assert me.get("/projects").json()["projects"] == []
    assert me.get("/timeline", params={"project": project_id}).status_code == 404


def test_more_than_a_hundred_repositories(client, github):
    github.repos = [
        {"id": n, "full_name": f"riya/{n}", "private": False} for n in range(1000, 1150)
    ]
    me = browser()
    log_in(me)
    assert len(me.get("/projects").json()["projects"]) == 150


@pytest.mark.parametrize("params", [{"code": "c", "state": "forged"}, {"code": "c"}, {}])
def test_callback_without_the_right_state_logs_nobody_in(client, db, github, params):
    me = browser()
    me.get("/auth/login")
    done = me.get("/auth/callback", params=params)
    assert done.headers["location"] == "https://blackbox.test/?login=expired"
    assert db.query(LoginSession).count() == 0


def test_someone_elses_login_link_does_not_work(client, db, github):
    """An attacker starts a login and sends the finished link to a victim."""
    attacker, victim = browser(), browser()
    start = attacker.get("/auth/login")
    state = parse_qs(urlparse(start.headers["location"]).query)["state"][0]
    victim.get("/auth/callback", params={"code": "c", "state": state})
    assert victim.get("/me").json()["user"] is None


def test_cancelled_and_failed_logins_say_so(client, github):
    me = browser()
    cancelled = me.get("/auth/callback", params={"error": "access_denied"})
    assert cancelled.headers["location"].endswith("/?login=cancelled")
    github.token_answer = {"error": "bad_verification_code"}
    assert log_in(me).headers["location"].endswith("/?login=failed")


@pytest.mark.parametrize(
    "bad", ["https://evil.com", "//evil.com", "/\\evil.com", "/a\r\nSet-Cookie: x=y", "evil"]
)
def test_login_never_sends_people_to_another_website(client, github, bad):
    assert log_in(browser(), next=bad).headers["location"] == "https://blackbox.test/projects"


def test_login_returns_to_the_page_you_came_from(client, github):
    done = log_in(browser(), next="/p/abc/incidents?x=1.2")
    assert done.headers["location"] == "https://blackbox.test/p/abc/incidents?x=1.2"


def test_login_without_a_github_app_says_unavailable(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "github_app_client_id", "")
    done = browser().get("/auth/login")
    assert done.headers["location"].endswith("/?login=unavailable")


def test_expired_session_is_logged_out(people, db):
    db.query(LoginSession).update({"expires_at": datetime.now(UTC) - timedelta(seconds=1)})
    db.commit()
    assert people.riya.get("/me").json()["user"] is None
    assert people.riya.get("/projects").status_code == 401


# --- The app's webhook ------------------------------------------------------------------

REPO = {"id": 100, "full_name": "riya/shop", "private": True}


def deliver(client, name, payload, secret="app-secret"):
    body = json.dumps({"installation": {"id": 7}, **payload}).encode()
    signature = "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    headers = {"X-GitHub-Event": name, "X-Hub-Signature-256": signature}
    return client.post("/webhooks/github-app", content=body, headers=headers)


PUSH = {
    "ref": "refs/heads/main",
    "repository": REPO,
    "commits": [
        {"id": "abc", "message": "Hello", "timestamp": "2026-12-23T10:00:00Z", "added": ["a.py"]}
    ],
}


def test_push_goes_to_the_repositorys_own_project(client, db):
    assert deliver(client, "push", PUSH).status_code == 202
    project = db.query(Project).filter_by(github_repo_id=100).one()
    assert (project.name, project.private, project.installation_id) == ("riya/shop", True, 7)
    assert db.query(Event).one().project_id == project.id
    assert client.get("/timeline").json()["count"] == 0


def test_app_webhook_needs_the_apps_own_secret(client, db):
    assert deliver(client, "push", PUSH, secret="test-secret").status_code == 401
    assert db.query(Event).count() == 0


def test_renamed_repository_keeps_its_history(client, db):
    deliver(client, "push", PUSH)
    renamed = {**PUSH, "repository": {**REPO, "full_name": "riya/store"}, "commits": []}
    deliver(client, "push", {**renamed, "commits": [{**PUSH["commits"][0], "id": "def"}]})
    project = db.query(Project).filter_by(github_repo_id=100).one()
    db.refresh(project)
    assert project.name == "riya/store"
    assert db.query(Event).filter_by(project_id=project.id).count() == 2


def test_installing_changing_and_removing_the_app(client, db):
    def connected():
        db.expire_all()
        rows = db.query(Project).filter(Project.installation_id.is_not(None))
        return sorted(p.name for p in rows)

    other = {"id": 101, "full_name": "riya/blog", "private": False}
    deliver(client, "installation", {"action": "created", "repositories": [REPO]})
    assert connected() == ["riya/shop"]
    deliver(
        client,
        "installation_repositories",
        {"action": "added", "repositories_added": [other], "repositories_removed": []},
    )
    assert connected() == ["riya/blog", "riya/shop"]
    deliver(
        client,
        "installation_repositories",
        {"action": "removed", "repositories_added": [], "repositories_removed": [REPO]},
    )
    assert connected() == ["riya/blog"]
    deliver(client, "installation", {"action": "deleted"})
    assert connected() == []
    assert deliver(client, "installation", {"action": "other"}).json()["status"] == "ignored"
