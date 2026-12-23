"""Staying logged in."""

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models import LoginSession, User

# Also how long someone can still see a repository after losing access to it on GitHub,
# because access is copied from GitHub at each login.
SESSION_LENGTH = timedelta(days=7)


def start_session(db: Session, user_id: uuid.UUID) -> str:
    """Log someone in. Returns the token for their browser."""
    now = datetime.now(UTC)
    db.execute(delete(LoginSession).where(LoginSession.expires_at <= now))
    token = secrets.token_urlsafe(32)
    db.add(LoginSession(token_hash=_hash(token), user_id=user_id, expires_at=now + SESSION_LENGTH))
    db.commit()
    return token


def find_user(db: Session, token: str) -> User | None:
    return db.scalar(
        select(User)
        .join(LoginSession, LoginSession.user_id == User.id)
        .where(LoginSession.token_hash == _hash(token), LoginSession.expires_at > datetime.now(UTC))
    )


def end_session(db: Session, token: str) -> None:
    db.execute(delete(LoginSession).where(LoginSession.token_hash == _hash(token)))
    db.commit()


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
