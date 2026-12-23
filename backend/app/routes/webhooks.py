import json
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response, status
from redis.exceptions import RedisError
from rq import Queue, Retry

from app.config import get_settings
from app.integrations import github
from app.queue import get_queue
from app.workers.tasks import save_events, save_repo_events, update_installation

router = APIRouter(prefix="/webhooks", tags=["webhooks"])

QueueDep = Annotated[Queue, Depends(get_queue)]
EventName = Annotated[str, Header(alias="X-GitHub-Event")]
Signature = Annotated[str | None, Header(alias="X-Hub-Signature-256")]
DeliveryId = Annotated[str | None, Header(alias="X-GitHub-Delivery")]


@router.post("/github", status_code=status.HTTP_202_ACCEPTED)
async def github_webhook(
    request: Request,
    response: Response,
    queue: QueueDep,
    event_name: EventName,
    signature: Signature = None,
    delivery_id: DeliveryId = None,
) -> dict:
    """A webhook added by hand to the demo's repository.

    Checks the signature and converts the payload here (fast, no database), then puts the
    events on the queue and answers 202. A worker saves them. GitHub gives up on a
    delivery after 10 seconds, so the endpoint never waits on the database.
    """
    payload = await _verified(request, get_settings().github_webhook_secret, signature)
    if event_name == "ping":
        # Sent once when you create the webhook, to check the connection.
        response.status_code = status.HTTP_200_OK
        return {"status": "pong"}
    events = _convert(event_name, payload)
    if not events:
        response.status_code = status.HTTP_200_OK
        return {"status": "ignored", "event": event_name, "events": 0}
    job_id = _enqueue(queue, delivery_id, save_events, events)
    return {"status": "queued", "event": event_name, "events": len(events), "job_id": job_id}


@router.post("/github-app", status_code=status.HTTP_202_ACCEPTED)
async def github_app_webhook(
    request: Request,
    response: Response,
    queue: QueueDep,
    event_name: EventName,
    signature: Signature = None,
    delivery_id: DeliveryId = None,
) -> dict:
    """Everything our GitHub App hears, from every repository it is installed on."""
    payload = await _verified(request, get_settings().github_app_webhook_secret, signature)
    try:
        if event_name in ("installation", "installation_repositories"):
            change = github.installation_change(event_name, payload)
            if change:
                _enqueue(queue, delivery_id, update_installation, *change)
                return {"status": "queued", "event": event_name}
        elif event_name in github.SUPPORTED_EVENTS:
            repo = github.repo_of(payload)
            events = _convert(event_name, payload)
            if events:
                _enqueue(queue, delivery_id, save_repo_events, repo, events)
                return {"status": "queued", "event": event_name, "events": len(events)}
    except (KeyError, TypeError, ValueError) as exc:
        raise _unexpected(event_name) from exc
    response.status_code = status.HTTP_200_OK
    return {"status": "ignored", "event": event_name}


async def _verified(request: Request, secret: str, signature: str | None) -> dict[str, Any]:
    """The payload, once its signature proves that GitHub sent it."""
    if not secret:
        # Refuse rather than accept unsigned data: misconfiguration should be loud.
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "The webhook secret is not set on the server"
        )
    # The signature is over the exact bytes GitHub sent, so read the raw body
    # before parsing it.
    body = await request.body()
    if not github.is_valid_signature(secret, body, signature):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid signature")
    try:
        payload = json.loads(body)
    except json.JSONDecodeError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Body is not JSON") from exc
    if not isinstance(payload, dict):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Body is not a JSON object")
    return payload


def _convert(event_name: str, payload: dict[str, Any]) -> list[dict[str, Any]]:
    """Blackbox events for a payload. Empty for kinds we don't use, or a CI run in progress."""
    try:
        return [e.model_dump(mode="json") for e in github.to_events(event_name, payload)]
    except (KeyError, TypeError, ValueError) as exc:
        raise _unexpected(event_name) from exc


def _unexpected(event_name: str) -> HTTPException:
    return HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"Unexpected {event_name} payload")


def _enqueue(queue: Queue, delivery_id: str | None, job, *args) -> str:
    try:
        return queue.enqueue(
            job,
            *args,
            # GitHub's delivery ID names the job, so a redelivery is easy to trace.
            job_id=f"github-{delivery_id}" if delivery_id else None,
            retry=Retry(max=3, interval=[5, 30, 120]),
        ).id
    except RedisError as exc:
        # Tell GitHub it failed, so the delivery shows red and can be redelivered.
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Queue unavailable, try again"
        ) from exc
