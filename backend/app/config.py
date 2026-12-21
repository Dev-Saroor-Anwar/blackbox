from functools import lru_cache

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


@lru_cache
def get_settings() -> Settings:
    return Settings()
