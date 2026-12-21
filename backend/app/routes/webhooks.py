import json
from typing import Annotated

from fastapi import APIRouter, Header, HTTPException, Request, status

from app.config import get_settings
from app.deps import DbSession
from app.integrations import github
from app.services.events import ingest_event

router = APIRouter(prefix="/webhooks", tags=["webhooks"])


@router.post("/github")
async def github_webhook(
    request: Request,
    db: DbSession,
    x_github_event: Annotated[str, Header()],
    x_hub_signature_256: Annotated[str | None, Header()] = None,
) -> dict:
    """Receive a webhook from GitHub. Supported: push, workflow_run, deployment(_status)."""
    secret = get_settings().github_webhook_secret
    if not secret:
        # Refuse rather than accept unsigned data: misconfiguration should be loud.
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "GITHUB_WEBHOOK_SECRET is not set")

    # The signature is over the exact bytes GitHub sent, so read the raw body
    # before parsing it.
    body = await request.body()
    if not github.is_valid_signature(secret, body, x_hub_signature_256):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid signature")

    if x_github_event == "ping":
        # Sent once when you create the webhook, to check the connection.
        return {"status": "pong"}

    if x_github_event not in github.SUPPORTED_EVENTS:
        # Fine to receive (e.g. "issues", "star"), just not useful to us.
        return {"status": "ignored", "event": x_github_event}

    try:
        payload = json.loads(body)
    except json.JSONDecodeError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Body is not JSON") from exc

    try:
        events = github.to_events(x_github_event, payload)
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY, f"Unexpected {x_github_event} payload"
        ) from exc

    created = sum(ingest_event(db, event)[1] for event in events)
    return {
        "status": "ok",
        "event": x_github_event,
        "received": len(events),
        "created": created,
    }
