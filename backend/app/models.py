import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, Index, String, UniqueConstraint, func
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
