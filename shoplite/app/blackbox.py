"""Reports what happens in this shop to Blackbox: releases and errors.

Copy this file into another Python app to connect it too. One rule matters most:
a problem reaching Blackbox must never break the shop, so failures are only logged.
"""

import logging
import traceback
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx

from app.config import get_settings
from app.releases import Release

logger = logging.getLogger("uvicorn.error")

SERVICE = "shoplite"
SERVICE_ROOT = Path(__file__).resolve().parent.parent


def send_event(
    source: str,
    type: str,
    payload: dict[str, Any],
    external_id: str,
    occurred_at: datetime | None = None,
) -> bool:
    """Send one event. Returns whether Blackbox accepted it; never raises."""
    settings = get_settings()
    try:
        response = httpx.post(
            f"{settings.blackbox_url.rstrip('/')}/events",
            json={
                "source": source,
                "type": type,
                "occurred_at": (occurred_at or datetime.now(UTC)).isoformat(),
                "external_id": external_id,
                "payload": {"service": SERVICE, **payload},
            },
            headers={"X-API-Key": settings.blackbox_api_key},
            timeout=5,
        )
        response.raise_for_status()
        return True
    except httpx.HTTPError as exc:
        logger.warning("Could not report %s to Blackbox: %s", type, exc)
        return False


def stack_files(error: BaseException) -> list[str]:
    """This app's files in the stack trace, starting with the one that raised.

    Library files are left out, and paths look like "shoplite/app/payment.py", the same
    as in GitHub's list of changed files, so errors can be matched to commits.
    """
    files: list[str] = []
    for frame in reversed(traceback.extract_tb(error.__traceback__)):
        path = Path(frame.filename).resolve()
        if not path.is_relative_to(SERVICE_ROOT) or ".venv" in path.parts:
            continue
        name = f"{SERVICE}/{path.relative_to(SERVICE_ROOT).as_posix()}"
        if name not in files:
            files.append(name)
    return files


def report_error(
    error: BaseException, endpoint: str, release: Release, occurred_at: datetime
) -> bool:
    return send_event(
        source="error",
        type=error.__class__.__name__,
        external_id=str(uuid.uuid4()),
        occurred_at=occurred_at,
        payload={
            "message": str(error),
            "files": stack_files(error),
            "endpoint": endpoint,
            "sha": release.sha,
        },
    )


def report_release(release: Release) -> bool:
    """Report the commit and then its deploy. Marked `demo`: no real commit was pushed."""
    commit_sent = send_event(
        source="github",
        type="commit",
        external_id=release.sha,
        payload={
            "sha": release.sha,
            "message": release.message,
            "files": ["shoplite/app/payment.py"],
            "demo": True,
        },
    )
    deploy_sent = send_event(
        source="deploy",
        type="deploy_success",
        external_id=f"{SERVICE}:{release.sha}",
        payload={"sha": release.sha, "environment": "production", "demo": True},
    )
    return commit_sent and deploy_sent
