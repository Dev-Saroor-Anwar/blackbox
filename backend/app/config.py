from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """App settings, read from environment variables or a .env file."""

    model_config = SettingsConfigDict(env_file=(".env", "../.env"), extra="ignore")

    database_url: str = "postgresql+psycopg://blackbox:blackbox@localhost:5433/blackbox"
    redis_url: str = "redis://localhost:6379/0"
    environment: str = "development"
    # The secret you type into the GitHub webhook settings. GitHub signs every
    # delivery with it, and Blackbox rejects anything not signed with it.
    github_webhook_secret: str = ""
    # Apps that report to POST /events send this in the X-API-Key header.
    blackbox_api_key: str = ""
    # Where people open the website. GitHub sends them back here after logging in.
    website_url: str = "http://localhost:3000"
    # The GitHub App people log in with and install on their repositories.
    github_app_slug: str = ""
    github_app_client_id: str = ""
    github_app_client_secret: str = ""
    github_app_webhook_secret: str = ""
    github_url: str = "https://github.com"
    github_api_url: str = "https://api.github.com"
    # Google Gemini writes the postmortems. Without a key they are filled in from a template.
    gemini_api_key: str = ""
    gemini_model: str = "gemini-helium"
    gemini_url: str = "https://generativelanguage.googleapis.com/v1/interactions"

    @property
    def login_enabled(self) -> bool:
        return bool(self.github_app_client_id and self.github_app_client_secret)

    @field_validator("website_url")
    @classmethod
    def no_trailing_slash(cls, url: str) -> str:
        return url.rstrip("/")

    @field_validator("database_url")
    @classmethod
    def use_psycopg_driver(cls, url: str) -> str:
        """Hosts like Neon and Render give "postgres://..." or "postgresql://..." URLs.
        SQLAlchemy needs to be told which driver to use, so rewrite them for psycopg 3."""
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url.removeprefix(prefix)
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()
