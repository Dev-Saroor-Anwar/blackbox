import hmac
from typing import Annotated

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db

# Use as a route parameter type to get a database session: `def route(db: DbSession)`.
DbSession = Annotated[Session, Depends(get_db)]


def require_api_key(x_api_key: Annotated[str | None, Header()] = None) -> None:
    """Only let known apps write events.

    With no key configured, writes are open in development (so local setup stays simple)
    and refused everywhere else, so a missing setting can't expose the live site.
    """
    settings = get_settings()
    if not settings.blackbox_api_key:
        if settings.environment == "development":
            return
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "BLACKBOX_API_KEY is not set")
    # Compare bytes: compare_digest rejects non-ASCII strings.
    if not hmac.compare_digest((x_api_key or "").encode(), settings.blackbox_api_key.encode()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or missing X-API-Key")
