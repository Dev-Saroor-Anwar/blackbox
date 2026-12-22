from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Read from environment variables, or the .env file at the top of the repo."""

    model_config = SettingsConfigDict(env_file=(".env", "../.env"), extra="ignore")

    blackbox_url: str = "http://localhost:8000"
    # Sent to Blackbox with every event. Also needed to switch releases on this shop.
    blackbox_api_key: str = ""
    environment: str = "development"


@lru_cache
def get_settings() -> Settings:
    return Settings()
