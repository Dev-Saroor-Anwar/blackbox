import hmac
import logging
import secrets
from typing import Annotated
from urllib.parse import quote, unquote

from fastapi import APIRouter, Cookie, Response, status
from fastapi.responses import RedirectResponse

from app.config import get_settings
from app.deps import SESSION_COOKIE, CurrentUser, DbSession
from app.integrations import github_login
from app.schemas import MeOut, UserOut
from app.services import sessions
from app.services.projects import save_login

logger = logging.getLogger(__name__)
router = APIRouter(tags=["login"])

# Holds the state, verifier and page to return to while someone is away at GitHub.
LOGIN_COOKIE = "blackbox_login"
LOGIN_MINUTES = 10


@router.get("/me", response_model=MeOut)
def me(user: CurrentUser) -> MeOut:
    """Who is logged in."""
    return MeOut(
        user=UserOut(login=user.login, avatar_url=user.avatar_url) if user else None,
        login_enabled=get_settings().login_enabled,
    )


@router.get("/auth/login")
def login(next: str = "/projects") -> RedirectResponse:
    """Send the browser to GitHub to log in."""
    if not get_settings().login_enabled:
        return _to_website("/?login=unavailable")
    state, verifier = secrets.token_urlsafe(24), secrets.token_urlsafe(48)
    response = RedirectResponse(
        github_login.login_url(state, verifier), status_code=status.HTTP_302_FOUND
    )
    _set_cookie(
        response, LOGIN_COOKIE, f"{state}.{verifier}.{quote(_safe_path(next))}", LOGIN_MINUTES * 60
    )
    return response


@router.get("/auth/callback")
def callback(
    db: DbSession,
    code: str = "",
    state: str = "",
    error: str = "",
    login_cookie: Annotated[str | None, Cookie(alias=LOGIN_COOKIE)] = None,
) -> RedirectResponse:
    """GitHub sends the browser back here after logging in."""
    if error:
        return _to_website("/?login=cancelled")
    # The state must match the one this same browser was given. Otherwise an attacker could
    # trick someone into being logged in to the attacker's account.
    expected, verifier, path = _read_login_cookie(login_cookie)
    if not code or not expected or not hmac.compare_digest(state.encode(), expected.encode()):
        return _to_website("/?login=expired")
    try:
        user = github_login.finish_login(code, verifier)
    except github_login.LoginError as exc:
        logger.warning("Login failed: %s", exc)
        return _to_website("/?login=failed")
    user_id = save_login(db, user.github_id, user.login, user.avatar_url, user.repos)
    response = _to_website(path)
    _set_cookie(
        response,
        SESSION_COOKIE,
        sessions.start_session(db, user_id),
        int(sessions.SESSION_LENGTH.total_seconds()),
    )
    return response


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    db: DbSession,
    response: Response,
    token: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None,
) -> None:
    if token:
        sessions.end_session(db, token)
    response.delete_cookie(SESSION_COOKIE, path="/")


def _to_website(path: str) -> RedirectResponse:
    response = RedirectResponse(
        f"{get_settings().website_url}{path}", status_code=status.HTTP_302_FOUND
    )
    response.delete_cookie(LOGIN_COOKIE, path="/")
    return response


def _set_cookie(response: Response, name: str, value: str, max_age: int) -> None:
    response.set_cookie(
        name,
        value,
        max_age=max_age,
        path="/",
        httponly=True,  # scripts on the page can't read it
        secure=get_settings().website_url.startswith("https://"),
        samesite="lax",  # other websites can't make requests with it
    )


def _read_login_cookie(value: str | None) -> tuple[str, str, str]:
    parts = (value or "").split(".", 2)
    if len(parts) != 3:
        return "", "", "/projects"
    return parts[0], parts[1], _safe_path(unquote(parts[2]))


def _safe_path(path: str) -> str:
    """Only pages of this website: "//evil.com" and "/\\\\evil.com" lead somewhere else."""
    safe = path.startswith("/") and not path.startswith(("//", "/\\")) and path.isprintable()
    return path if safe else "/projects"
