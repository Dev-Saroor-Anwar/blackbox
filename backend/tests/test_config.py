import pytest

from app.config import Settings


@pytest.mark.parametrize(
    "given",
    [
        "postgres://u:p@ep-cool-name.ap-southeast-1.aws.neon.tech/neondb?sslmode=require",
        "postgresql://u:p@ep-cool-name.ap-southeast-1.aws.neon.tech/neondb?sslmode=require",
        "postgresql+psycopg://u:p@ep-cool-name.ap-southeast-1.aws.neon.tech/neondb?sslmode=require",
    ],
)
def test_hosted_database_urls_use_the_psycopg_driver(given):
    url = Settings(database_url=given).database_url
    assert url == (
        "postgresql+psycopg://u:p@ep-cool-name.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
    )
