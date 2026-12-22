import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

# Every place an event can come from. Add a new one here when you add a new integration.
EventSource = Literal["github", "ci", "deploy", "error", "alert"]


class EventIn(BaseModel):
    """An event as sent to POST /events, already normalised by whoever sends it."""

    source: EventSource
    type: str = Field(min_length=1, max_length=64, examples=["commit"])
    # Must include a timezone (e.g. "2026-12-19T10:30:00Z"), so events from
    # different machines line up correctly on the timeline.
    occurred_at: AwareDatetime
    external_id: str = Field(min_length=1, max_length=255, examples=["a1b2c3d"])
    payload: dict[str, Any] = Field(default_factory=dict)


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    source: str
    type: str
    occurred_at: datetime
    received_at: datetime
    external_id: str
    payload: dict[str, Any]


class TimelineOut(BaseModel):
    events: list[EventOut]
    count: int


class IncidentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    status: Literal["open", "resolved"]
    error_type: str
    started_at: datetime
    last_error_at: datetime
    detected_at: datetime
    resolved_at: datetime | None
    error_count: int
    baseline_per_minute: float
    threshold_per_minute: float


class IncidentsOut(BaseModel):
    incidents: list[IncidentOut]
    count: int
