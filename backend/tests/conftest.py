import os

# Point the app at a separate test database *before* the app is imported.
os.environ.setdefault(
    "DATABASE_URL", "postgresql+psycopg://blackbox:blackbox@localhost:5433/blackbox_test"
)
os.environ["GITHUB_WEBHOOK_SECRET"] = "test-secret"
# Fixed here so a developer's own .env can't change how the tests behave.
os.environ["BLACKBOX_API_KEY"] = ""
os.environ["ENVIRONMENT"] = "development"
os.environ["WEBSITE_URL"] = "https://blackbox.test"
os.environ["GITHUB_APP_SLUG"] = "blackbox-test"
os.environ["GITHUB_APP_CLIENT_ID"] = "client-id"
os.environ["GITHUB_APP_CLIENT_SECRET"] = "client-secret"
os.environ["GITHUB_APP_WEBHOOK_SECRET"] = "app-secret"
os.environ["GEMINI_API_KEY"] = ""  # tests must never call the real AI

import fakeredis  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from rq import Queue  # noqa: E402
from sqlalchemy import delete, event  # noqa: E402

from app import models  # noqa: E402
from app.db import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.queue import EVENTS_QUEUE, get_queue  # noqa: E402


@event.listens_for(models.Event, "init")
@event.listens_for(models.Incident, "init")
def _demo_unless_told_otherwise(target, args, kwargs):
    """Most tests are about one project, so events they make belong to the demo by default.
    Only in tests: the real code has no default, so data can't end up in the public demo."""
    kwargs.setdefault("project_id", models.DEMO_PROJECT_ID)


@pytest.fixture(scope="session", autouse=True)
def _schema():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as session:
        session.add(models.Project(id=models.DEMO_PROJECT_ID, name="Demo", private=False))
        session.commit()
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session
        session.rollback()
    with engine.begin() as conn:
        conn.exec_driver_sql("TRUNCATE events, incidents, postmortems, users, sessions CASCADE")
        conn.execute(delete(models.Project).where(models.Project.id != models.DEMO_PROJECT_ID))


@pytest.fixture
def queue(monkeypatch):
    """An in-memory queue that runs each job the moment it's added (no worker needed)."""
    queue = Queue(EVENTS_QUEUE, connection=fakeredis.FakeRedis(), is_async=False)
    monkeypatch.setattr("app.workers.tasks.get_queue", lambda: queue)
    return queue


@pytest.fixture
def client(queue):
    app.dependency_overrides[get_queue] = lambda: queue
    yield TestClient(app, base_url="https://blackbox.test")
    app.dependency_overrides.clear()
