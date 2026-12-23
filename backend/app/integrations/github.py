"""Turning GitHub webhooks into Blackbox events.

GitHub sends a POST for each thing that happens in a repository. The kind of event is in
the `X-GitHub-Event` header, and the body is JSON whose shape depends on that kind.
https://docs.github.com/en/webhooks/webhook-events-and-payloads
"""

import hashlib
import hmac
from typing import Any

from app.schemas import EventIn


def is_valid_signature(secret: str, body: bytes, signature_header: str | None) -> bool:
    """Check the `X-Hub-Signature-256` header, which proves GitHub sent this request.

    GitHub computes HMAC-SHA256 of the raw body with the shared secret and sends
    "sha256=<hex>". We compute the same and compare. `compare_digest` takes the same time
    whether the first or last character differs, so an attacker can't guess it bit by bit.
    """
    if not secret or not signature_header or not signature_header.startswith("sha256="):
        return False
    expected = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(f"sha256={expected}", signature_header)


def to_events(event_name: str, payload: dict[str, Any]) -> list[EventIn]:
    """Convert one webhook delivery into zero or more events. Unknown kinds give []."""
    handler = _HANDLERS.get(event_name)
    return handler(payload) if handler else []


def _repo(payload: dict[str, Any]) -> str | None:
    return (payload.get("repository") or {}).get("full_name")


def _push(payload: dict[str, Any]) -> list[EventIn]:
    """One `commit` event per commit, keeping the files it changed.

    The commit SHA is the external ID, so a commit pushed again (to another branch, or a
    redelivered webhook) is stored once.
    """
    ref = payload.get("ref", "")
    branch = ref.removeprefix("refs/heads/") if ref.startswith("refs/heads/") else None
    events = []
    for commit in payload.get("commits", []):
        files = sorted(
            set(commit.get("added", []))
            | set(commit.get("modified", []))
            | set(commit.get("removed", []))
        )
        events.append(
            EventIn(
                source="github",
                type="commit",
                occurred_at=commit["timestamp"],
                external_id=commit["id"],
                payload={
                    "sha": commit["id"],
                    "message": commit.get("message", ""),
                    "author": (commit.get("author") or {}).get("name"),
                    "url": commit.get("url"),
                    "repo": _repo(payload),
                    "branch": branch,
                    "files": files,
                },
            )
        )
    return events


def _workflow_run(payload: dict[str, Any]) -> list[EventIn]:
    """A finished CI run becomes `ci_success`, `ci_failure`, `ci_cancelled`, ...

    Only finished runs are kept: "requested" and "in_progress" would clutter the timeline.
    """
    if payload.get("action") != "completed":
        return []
    run = payload["workflow_run"]
    conclusion = run.get("conclusion") or "unknown"
    return [
        EventIn(
            source="ci",
            type=f"ci_{conclusion}",
            occurred_at=run["updated_at"],
            # A re-run of the same workflow has a new attempt number, so it's a new event.
            external_id=f"{run['id']}:{run.get('run_attempt', 1)}",
            payload={
                "workflow": run.get("name"),
                "conclusion": conclusion,
                "sha": run.get("head_sha"),
                "branch": run.get("head_branch"),
                "url": run.get("html_url"),
                "repo": _repo(payload),
            },
        )
    ]


def _deployment(payload: dict[str, Any]) -> list[EventIn]:
    """A deployment was requested: `deploy_created`."""
    deployment = payload["deployment"]
    return [
        EventIn(
            source="deploy",
            type="deploy_created",
            occurred_at=deployment["created_at"],
            external_id=f"deployment:{deployment['id']}",
            payload={
                "deployment_id": deployment["id"],
                "environment": deployment.get("environment"),
                "sha": deployment.get("sha"),
                "ref": deployment.get("ref"),
                "repo": _repo(payload),
            },
        )
    ]


def _deployment_status(payload: dict[str, Any]) -> list[EventIn]:
    """A deployment changed state: `deploy_success`, `deploy_failure`, `deploy_in_progress`..."""
    status = payload["deployment_status"]
    deployment = payload.get("deployment") or {}
    state = status.get("state") or "unknown"
    return [
        EventIn(
            source="deploy",
            type=f"deploy_{state}",
            occurred_at=status["created_at"],
            external_id=f"deployment_status:{status['id']}",
            payload={
                "deployment_id": deployment.get("id"),
                "state": state,
                "environment": status.get("environment") or deployment.get("environment"),
                "sha": deployment.get("sha"),
                "url": status.get("environment_url") or status.get("target_url"),
                "repo": _repo(payload),
            },
        )
    ]


_HANDLERS = {
    "push": _push,
    "workflow_run": _workflow_run,
    "deployment": _deployment,
    "deployment_status": _deployment_status,
}
SUPPORTED_EVENTS = sorted(_HANDLERS)


# --- GitHub App -------------------------------------------------------------------------


def repo_of(payload: dict[str, Any]) -> dict[str, Any]:
    """The repository an app webhook is about, as arguments for services.projects.Repo."""
    return _repo_args(payload["repository"], int(payload["installation"]["id"]))


def installation_change(
    event_name: str, payload: dict[str, Any]
) -> tuple[int, list[dict[str, Any]], list[int], bool] | None:
    """(installation, repositories added, repository ids removed, everything removed?)

    None for changes that don't affect which repositories we can see.
    """
    installation_id = int(payload["installation"]["id"])
    action = payload.get("action")
    if event_name == "installation_repositories":
        added = [_repo_args(r, installation_id) for r in payload.get("repositories_added", [])]
        removed = [int(r["id"]) for r in payload.get("repositories_removed", [])]
        return installation_id, added, removed, False
    if action in ("created", "unsuspend"):
        repos = [_repo_args(r, installation_id) for r in payload.get("repositories") or []]
        return installation_id, repos, [], False
    if action in ("deleted", "suspend"):
        return installation_id, [], [], True
    return None


def _repo_args(repo: dict[str, Any], installation_id: int) -> dict[str, Any]:
    return {
        "github_repo_id": int(repo["id"]),
        "name": str(repo["full_name"]),
        "private": bool(repo["private"]),
        "installation_id": installation_id,
    }
