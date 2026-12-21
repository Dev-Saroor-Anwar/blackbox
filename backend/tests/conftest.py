import os

# Point the app at a separate test database *before* the app is imported.
os.environ.setdefault(
    "DATABASE_URL", "postgresql+psycopg://blackbox:blackbox@localhost:5433/blackbox_test"
)
os.environ["GITHUB_WEBHOOK_SECRET"] = "test-secret"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import models  # noqa: E402, F401
from app.db import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _schema():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session
        session.rollback()
    with engine.begin() as conn:
        conn.exec_driver_sql("TRUNCATE events")


@pytest.fixture
def client():
    return TestClient(app)
