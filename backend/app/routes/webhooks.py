import json
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response, status
from redis.exceptions import RedisError
from rq import Queue, Retry

from app.config import get_settings
from app.integrations import github
from app.queue import get_queue
from app.workers.tasks import save_events

router = APIRouter(prefix="/webhooks", tags=["webhooks"])


@router.post("/github", status_code=status.HTTP_202_ACCEPTED)
async def github_webhook(
    request: Request,
    response: Response,
    queue: Annotated[Queue, Depends(get_queue)],
    x_github_event: Annotated[str, Header()],
    x_hub_signature_256: Annotated[str | None, Header()] = None,
    x_github_delivery: Annotated[str | None, Header()] = None,
) -> dict:
    """Receive a webhook from GitHub. Supported: push, workflow_run, deployment(_status).

    Checks the signature and converts the payload here (fast, no database), then puts the
    events on the queue and answers 202. A worker saves them. GitHub gives up on a
    delivery after 10 seconds, so the endpoint never waits on the database.
    """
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
        response.status_code = status.HTTP_200_OK
        return {"status": "pong"}

    if x_github_event not in github.SUPPORTED_EVENTS:
        # Fine to receive (e.g. "issues", "star"), just not useful to us.
        response.status_code = status.HTTP_200_OK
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

    if not events:
        # e.g. a CI run that has only just started.
        response.status_code = status.HTTP_200_OK
        return {"status": "ok", "event": x_github_event, "events": 0}

    try:
        job = queue.enqueue(
            save_events,
            [e.model_dump(mode="json") for e in events],
            # GitHub's delivery ID names the job, so a redelivery is easy to trace.
            job_id=f"github-{x_github_delivery}" if x_github_delivery else None,
            retry=Retry(max=3, interval=[5, 30, 120]),
        )
    except RedisError as exc:
        # Tell GitHub it failed, so the delivery shows red and can be redelivered.
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Queue unavailable, try again"
        ) from exc

    return {"status": "queued", "event": x_github_event, "events": len(events), "job_id": job.id}
