import hashlib
import hmac
import uuid
from typing import Annotated

from fastapi import Cookie, Depends, Header, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import DEMO_PROJECT_ID, Project, User
from app.services import sessions
from app.services.projects import can_see

SESSION_COOKIE = "blackbox_session"

# Use as a route parameter type to get a database session: `def route(db: DbSession)`.
DbSession = Annotated[Session, Depends(get_db)]


def current_user(
    db: DbSession, token: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None
) -> User | None:
    return sessions.find_user(db, token) if token else None


# The person who is logged in, or None.
CurrentUser = Annotated[User | None, Depends(current_user)]


def logged_in_user(user: CurrentUser) -> User:
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Log in first")
    return user


LoggedInUser = Annotated[User, Depends(logged_in_user)]


def find_project(
    db: DbSession,
    user: CurrentUser,
    project: Annotated[str, Query(description='"demo", or a project id')] = "demo",
) -> Project:
    """The project named by ?project=, if this person may see it."""
    try:
        project_id = DEMO_PROJECT_ID if project == "demo" else uuid.UUID(project)
    except ValueError:
        project_id = None
    if project_id is None or not can_see(db, user, project_id):
        if user is None:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Log in first")
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such project")
    return db.get_one(Project, project_id)


FoundProject = Annotated[Project, Depends(find_project)]


def writing_project_id(
    db: DbSession, x_api_key: Annotated[str | None, Header()] = None
) -> uuid.UUID:
    """The project that an app reports to, decided by its X-API-Key.

    The key in the server's settings belongs to the demo. If that isn't set, writing to the
    demo without a key is allowed in development and refused everywhere else, so a missing
    setting can't open the live site to fake events.
    """
    settings = get_settings()
    demo_key = settings.blackbox_api_key
    if x_api_key:
        # Compare bytes: compare_digest rejects non-ASCII strings.
        if demo_key and hmac.compare_digest(x_api_key.encode(), demo_key.encode()):
            return DEMO_PROJECT_ID
        found = db.scalar(select(Project.id).where(Project.api_key_hash == hash_key(x_api_key)))
        if found:
            return found
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Unknown X-API-Key")
    if demo_key:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "X-API-Key is missing")
    if settings.environment != "development":
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "BLACKBOX_API_KEY is not set")
    return DEMO_PROJECT_ID


WritingProjectId = Annotated[uuid.UUID, Depends(writing_project_id)]


def hash_key(key: str) -> str:
    """Keys are long and random, so a plain fast hash is enough to store them safely."""
    return hashlib.sha256(key.encode()).hexdigest()
