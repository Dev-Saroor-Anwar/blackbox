import os

# Point the app at a separate test database *before* the app is imported.
os.environ.setdefault(
    "DATABASE_URL", "postgresql+psycopg://blackbox:blackbox@localhost:5433/blackbox_test"
)
os.environ["GITHUB_WEBHOOK_SECRET"] = "test-secret"
# Fixed here so a developer's own .env can't change how the tests behave.
os.environ["BLACKBOX_API_KEY"] = ""
os.environ["ENVIRONMENT"] = "development"
os.environ["GEMINI_API_KEY"] = ""  # tests must never call the real AI

import fakeredis  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from rq import Queue  # noqa: E402

from app import models  # noqa: E402, F401
from app.db import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.queue import EVENTS_QUEUE, get_queue  # noqa: E402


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
        conn.exec_driver_sql("TRUNCATE events, incidents, postmortems")


@pytest.fixture
def queue(monkeypatch):
    """An in-memory queue that runs each job the moment it's added (no worker needed)."""
    queue = Queue(EVENTS_QUEUE, connection=fakeredis.FakeRedis(), is_async=False)
    monkeypatch.setattr("app.workers.tasks.get_queue", lambda: queue)
    return queue


@pytest.fixture
def client(queue):
    app.dependency_overrides[get_queue] = lambda: queue
    yield TestClient(app)
    app.dependency_overrides.clear()
