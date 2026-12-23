"""Working out which change most likely caused an incident.

Every commit or deploy that went live in the 2 hours before the errors gets a score from
four signals. Each one also gives a sentence, so people can see why and disagree.
"""

import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Event, Incident
from app.schemas import Suspect

# How much each signal counts. They add up to 1.
WEIGHTS = {"files": 0.45, "time": 0.30, "deployed": 0.15, "size": 0.10}

# Only changes that went live this long before the errors are considered.
WINDOW = timedelta(hours=2)
# A new version can start failing just before its deploy is reported as finished.
DEPLOY_GRACE = timedelta(minutes=1)
# How far back to read commits and deploys, to match a deploy to the commits it contains.
HISTORY = timedelta(hours=24)
# Suspicion halves for every 10 minutes a change was live without errors.
HALF_LIFE_MINUTES = 10

MAX_SUSPECTS = 5
MIN_SCORE = 20
# Used when we can't tell, e.g. a deploy whose commit we never received.
UNKNOWN = 0.3


@dataclass
class ErrorEvidence:
    """What the incident's errors say about where they came from."""

    raised_in: set[str] = field(default_factory=set)  # first file of each stack trace
    passed_through: set[str] = field(default_factory=set)  # the other files
    versions: set[str] = field(default_factory=set)  # commits the failing app was running


@dataclass
class Change:
    event: Event  # the commit, or the deploy if we don't have its commit
    deploy: Event | None  # the deploy that made it live

    @property
    def sha(self) -> str | None:
        return self.event.payload.get("sha")

    @property
    def live_at(self) -> datetime:
        return self.deploy.occurred_at if self.deploy else self.event.occurred_at


def find_suspects(db: Session, incident: Incident) -> list[Suspect]:
    """The likeliest causes of an incident, best match first."""
    evidence = _read_evidence(db, incident)
    changes, deploys_known = _recent_changes(db, incident)
    suspects = [_score(c, evidence, incident.started_at, deploys_known) for c in changes]
    suspects = [s for s in suspects if s.score >= MIN_SCORE]
    suspects.sort(key=lambda s: (-s.score, str(s.event_id)))
    return suspects[:MAX_SUSPECTS]


# --- Gathering --------------------------------------------------------------------------


def _read_evidence(db: Session, incident: Incident) -> ErrorEvidence:
    payloads = db.scalars(
        select(Event.payload)
        .where(
            Event.project_id == incident.project_id,
            Event.source == "error",
            Event.type == incident.error_type,
            Event.occurred_at >= incident.started_at,
            Event.occurred_at <= incident.last_error_at,
        )
        .order_by(Event.occurred_at)
        .limit(200)  # plenty: errors in one spike look alike
    )
    evidence = ErrorEvidence()
    for payload in payloads:
        files = _files(payload)
        evidence.raised_in.update(files[:1])
        evidence.passed_through.update(files[1:])
        if payload.get("sha"):
            evidence.versions.add(str(payload["sha"]))
    return evidence


def _recent_changes(db: Session, incident: Incident) -> tuple[list[Change], bool]:
    """Changes that went live in the window, and whether this team reports deploys at all."""
    started_at = incident.started_at
    events = db.scalars(
        select(Event)
        .where(
            Event.project_id == incident.project_id,
            Event.occurred_at >= started_at - HISTORY,
            Event.occurred_at <= started_at + DEPLOY_GRACE,
            Event.type.in_(["commit", "deploy_success"]),
            Event.source.in_(["github", "deploy"]),
        )
        .order_by(Event.occurred_at)
    ).all()
    deploys = [e for e in events if e.source == "deploy"]
    commits = {e.external_id: e for e in events if e.source == "github"}

    # A deploy can ship a commit older than our history, so look those up by SHA.
    missing = {d.payload.get("sha") for d in deploys} - commits.keys() - {None}
    if missing:
        older = select(Event).where(
            Event.project_id == incident.project_id,
            Event.source == "github",
            Event.external_id.in_(missing),
        )
        commits.update({e.external_id: e for e in db.scalars(older)})

    changes = [Change(c, _deploy_of(c, deploys, commits)) for c in commits.values()]
    changes += [Change(d, d) for d in deploys if d.payload.get("sha") not in commits]

    def in_window(change: Change) -> bool:
        latest = started_at + (DEPLOY_GRACE if change.deploy else timedelta())
        return started_at - WINDOW <= change.live_at <= latest

    return [c for c in changes if in_window(c)], bool(deploys)


def _deploy_of(commit: Event, deploys: list[Event], commits: dict[str, Event]) -> Event | None:
    """The first deploy that contained this commit.

    GitHub reports only the newest commit of a deploy. Pushing three commits and deploying
    the last one ships all three, so older commits on the same branch count as deployed too.
    """
    for deploy in deploys:  # oldest first
        head = commits.get(deploy.payload.get("sha") or "")
        if head is None:
            continue
        if head.external_id == commit.external_id:
            return deploy
        branch = (commit.payload.get("repo"), commit.payload.get("branch"))
        same_branch = None not in branch and branch == (
            head.payload.get("repo"),
            head.payload.get("branch"),
        )
        if same_branch and commit.occurred_at <= head.occurred_at:
            return deploy
    return None


# --- Scoring ----------------------------------------------------------------------------


def _score(
    change: Change, evidence: ErrorEvidence, started_at: datetime, deploys_known: bool
) -> Suspect:
    files = _files(change.event.payload)
    signals = {
        "files": _files_signal(files, evidence),
        "time": _time_signal(change, started_at),
        "deployed": _deployed_signal(change, evidence, deploys_known),
        "size": _size_signal(files),
    }
    payload = change.event.payload
    is_commit = change.event.source == "github"
    title = (payload.get("message") or "").split("\n")[0] if is_commit else ""
    return Suspect(
        event_id=uuid.UUID(str(change.event.id)),
        kind="commit" if is_commit else "deploy",
        title=title or f"{'Commit' if is_commit else 'Deploy of'} {(change.sha or 'unknown')[:7]}",
        sha=change.sha,
        author=payload.get("author"),
        url=payload.get("url"),
        files=files,
        deployed_at=change.deploy.occurred_at if change.deploy else None,
        score=round(100 * sum(WEIGHTS[name] * value for name, (value, _) in signals.items())),
        reasons=[reason for _, reason in signals.values() if reason],
        simulated=payload.get("demo") is True,
    )


def _files_signal(files: list[str], evidence: ErrorEvidence) -> tuple[float, str]:
    if not files:
        return UNKNOWN, "We don't know which files it changed"
    if not evidence.raised_in:
        return UNKNOWN, "The errors don't say which file they came from"
    for file in files:
        if any(_same_file(file, seen) for seen in evidence.raised_in):
            return 1.0, f"Changed {file}, where the error was raised"
    for file in files:
        if any(_same_file(file, seen) for seen in evidence.passed_through):
            return 0.6, f"Changed {file}, which is in the error's stack trace"
    return 0.0, "Didn't change any file in the error's stack trace"


def _time_signal(change: Change, started_at: datetime) -> tuple[float, str]:
    minutes = max((started_at - change.live_at).total_seconds() / 60, 0)
    verb = "Went live" if change.deploy else "Committed"
    if minutes < 1:
        when = "less than a minute"
    else:
        when = f"{round(minutes)} minute{'' if round(minutes) == 1 else 's'}"
    return 0.5 ** (minutes / HALF_LIFE_MINUTES), f"{verb} {when} before the errors started"


def _deployed_signal(
    change: Change, evidence: ErrorEvidence, deploys_known: bool
) -> tuple[float, str]:
    if change.sha and change.sha in evidence.versions:
        return 1.0, "The failing app was running exactly this version"
    if change.deploy:
        return 0.7, ""  # the time signal already says when it went live
    if not deploys_known:
        return UNKNOWN, "No deploys were reported, so we can't tell if it was live"
    return 0.0, "Wasn't deployed before the errors started"


def _size_signal(files: list[str]) -> tuple[float, str]:
    if not files:
        return UNKNOWN, ""
    if all(_is_harmless(f) for f in files):
        return 0.0, "Only changed docs or tests"
    size = min(0.3 + len(files) / 20, 1.0)
    return size, f"A large change: {len(files)} files" if len(files) >= 10 else ""


def _files(payload: dict) -> list[str]:
    """The payload's file list. Any app can send events, so don't trust its shape."""
    files = payload.get("files")
    return [f for f in files if isinstance(f, str) and f] if isinstance(files, list) else []


def _same_file(changed: str, seen: str) -> bool:
    """Compare a repo path with a stack trace path, which may be absolute.

    "app/payment.py" matches "/srv/app/payment.py". A bare "main.py" only matches exactly,
    because most projects have several.
    """
    changed, seen = changed.replace("\\", "/"), seen.replace("\\", "/")
    if changed == seen:
        return True
    shorter, longer = sorted((changed.lstrip("/"), seen.lstrip("/")), key=len)
    return "/" in shorter and longer.endswith("/" + shorter)


def _is_harmless(file: str) -> bool:
    parts = file.lower().split("/")
    return (
        parts[-1].endswith((".md", ".txt", ".rst"))
        and parts[-1] != "requirements.txt"
        or any(p in ("docs", "tests", "test", "e2e") for p in parts[:-1])
        or parts[-1].startswith("test_")
    )
