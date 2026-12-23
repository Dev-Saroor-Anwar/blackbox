import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Event(Base):
    """One thing that happened around the codebase: a commit, CI run, deploy, error, alert...

    Every source is normalised into this single table, so the timeline is one query
    and a new source needs no schema change.
    """

    __tablename__ = "events"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Where it came from: "github", "ci", "deploy", "error", "alert"
    source: Mapped[str] = mapped_column(String(32))
    # What it was: "commit", "deploy_started", "error", ...
    type: Mapped[str] = mapped_column(String(64))
    # When it happened, according to the source (the timeline is sorted by this).
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # When Blackbox received it (can be later, or out of order).
    received_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    # The source's own ID (e.g. GitHub's delivery ID). Used to ignore duplicates.
    external_id: Mapped[str] = mapped_column(String(255))
    # The raw details, whatever shape the source sends.
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)

    __table_args__ = (
        UniqueConstraint("source", "external_id", name="uq_events_source_external_id"),
        Index("ix_events_occurred_at", "occurred_at"),
    )


class Incident(Base):
    """A period when one type of error happened far more often than normal."""

    __tablename__ = "incidents"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # "open" while errors continue, "resolved" once they stop.
    status: Mapped[str] = mapped_column(String(16), default="open")
    error_type: Mapped[str] = mapped_column(String(64))
    # The first error of the spike. Suspects are the changes made before this moment.
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_error_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    detected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Errors of this type since started_at.
    error_count: Mapped[int] = mapped_column(Integer)
    # Why it counted as a spike: normal errors per minute, and the limit that was crossed.
    baseline_per_minute: Mapped[float] = mapped_column(Float)
    threshold_per_minute: Mapped[float] = mapped_column(Float)
    # The changes most likely to have caused it, best match first (see services/suspects.py).
    # Worked out again on every check while open, so a late webhook is still considered.
    suspects: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, server_default="[]")

    __table_args__ = (
        # The database itself guarantees one open incident per error type.
        Index(
            "uq_incidents_one_open_per_type",
            "error_type",
            unique=True,
            postgresql_where=text("status = 'open'"),
        ),
        Index("ix_incidents_started_at", "started_at"),
    )


class Postmortem(Base):
    """The written report about one incident."""

    __tablename__ = "postmortems"

    incident_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("incidents.id", ondelete="CASCADE"), primary_key=True
    )
    # Markdown. "[2]" refers to source number 2.
    markdown: Mapped[str] = mapped_column(Text)
    # The facts it is based on: [{"number": 2, "text": "...", "event_id": "..."}]
    sources: Mapped[list[dict[str, Any]]] = mapped_column(JSONB)
    # "ai" or "template"
    written_by: Mapped[str] = mapped_column(String(16))
    model: Mapped[str | None] = mapped_column(String(64))
    # Was the incident still open? If so, the report can be written again once it's over.
    while_open: Mapped[bool]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
