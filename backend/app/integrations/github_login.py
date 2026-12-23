"""Logging in with our GitHub App.

https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app

The token GitHub gives us is used once, to ask who this is and which repositories they can
see, and then forgotten. It is never stored.
"""

import base64
import hashlib
from dataclasses import dataclass
from urllib.parse import urlencode

import httpx

from app.config import get_settings
from app.services.projects import Repo

MAX_PAGES = 10  # of 100 repositories each


class LoginError(Exception):
    """GitHub didn't accept the login, or couldn't be reached."""


@dataclass(frozen=True)
class GitHubUser:
    github_id: int
    login: str
    avatar_url: str | None
    repos: list[Repo]


def callback_url() -> str:
    return f"{get_settings().website_url}/api/auth/callback"


def login_url(state: str, verifier: str) -> str:
    """Where to send someone to log in. `verifier` is a secret only their browser holds."""
    settings = get_settings()
    digest = hashlib.sha256(verifier.encode()).digest()
    query = urlencode(
        {
            "client_id": settings.github_app_client_id,
            "redirect_uri": callback_url(),
            "state": state,
            "code_challenge": base64.urlsafe_b64encode(digest).rstrip(b"=").decode(),
            "code_challenge_method": "S256",
        }
    )
    return f"{settings.github_url}/login/oauth/authorize?{query}"


def install_url() -> str | None:
    settings = get_settings()
    if not settings.github_app_slug:
        return None
    return f"{settings.github_url}/apps/{settings.github_app_slug}/installations/new"


def finish_login(code: str, verifier: str) -> GitHubUser:
    settings = get_settings()
    try:
        with httpx.Client(timeout=15) as http:
            answer = http.post(
                f"{settings.github_url}/login/oauth/access_token",
                headers={"Accept": "application/json"},
                data={
                    "client_id": settings.github_app_client_id,
                    "client_secret": settings.github_app_client_secret,
                    "code": code,
                    "redirect_uri": callback_url(),
                    "code_verifier": verifier,
                },
            )
            answer.raise_for_status()
            # GitHub reports a wrong or used code with status 200 and an "error" field.
            token = answer.json().get("access_token")
            if not token:
                raise LoginError("GitHub refused the login code")
            http.headers = httpx.Headers(
                {
                    "Authorization": f"Bearer {token}",
                    "Accept": "application/vnd.github+json",
                    "User-Agent": "blackbox",
                }
            )
            me = _get(http, "/user")
            return GitHubUser(
                github_id=int(me["id"]),
                login=str(me["login"]),
                avatar_url=me.get("avatar_url"),
                repos=_repos(http),
            )
    except (httpx.HTTPError, KeyError, TypeError, ValueError) as exc:
        raise LoginError(f"unexpected answer from GitHub ({exc.__class__.__name__})") from exc


def _repos(http: httpx.Client) -> list[Repo]:
    """Repositories that have our app installed AND that this person can see."""
    return [
        Repo(
            github_repo_id=int(repo["id"]),
            name=str(repo["full_name"]),
            private=bool(repo["private"]),
            installation_id=int(installation["id"]),
        )
        for installation in _all(http, "/user/installations", "installations")
        for repo in _all(
            http, f"/user/installations/{int(installation['id'])}/repositories", "repositories"
        )
    ]


def _all(http: httpx.Client, path: str, key: str) -> list[dict]:
    items: list[dict] = []
    for page in range(1, MAX_PAGES + 1):
        batch = _get(http, path, per_page=100, page=page)[key]
        items += batch
        if len(batch) < 100:
            break
    return items


def _get(http: httpx.Client, path: str, **params: int) -> dict:
    response = http.get(f"{get_settings().github_api_url}{path}", params=params)
    response.raise_for_status()
    return response.json()
