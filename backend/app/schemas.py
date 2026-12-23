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


class Suspect(BaseModel):
    """A change that may have caused an incident, and why we think so."""

    # The commit or deploy on the timeline.
    event_id: uuid.UUID
    kind: Literal["commit", "deploy"]
    title: str
    sha: str | None
    author: str | None
    url: str | None
    files: list[str]
    # When it went live; None if we never saw it deployed.
    deployed_at: datetime | None
    # 0-100. A way to rank suspects, not a probability.
    score: int
    reasons: list[str]
    # Reported by a demo app: no real commit was pushed.
    simulated: bool = False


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
    suspects: list[Suspect]


class IncidentsOut(BaseModel):
    incidents: list[IncidentOut]
    count: int


class ErrorBucket(BaseModel):
    start: datetime
    errors: int


class IncidentErrorsOut(BaseModel):
    """How many errors happened around an incident, for a chart."""

    # Each bucket covers this many minutes: 1, or more for long incidents.
    bucket_minutes: int
    buckets: list[ErrorBucket]
    # The first error of the incident, as an example.
    example: EventOut | None


class Source(BaseModel):
    number: int
    text: str
    # The event on the timeline that this fact comes from.
    event_id: uuid.UUID | None


class UserOut(BaseModel):
    login: str
    avatar_url: str | None


class MeOut(BaseModel):
    # Null for visitors who aren't logged in.
    user: UserOut | None
    # False if this server has no GitHub App set up.
    login_enabled: bool


class ProjectOut(BaseModel):
    # "demo", or the project's id.
    id: str
    name: str
    private: bool
    # Is our GitHub App still installed on the repository?
    connected: bool
    has_key: bool
    last_event_at: datetime | None


class ProjectsOut(BaseModel):
    projects: list[ProjectOut]
    # Where to choose which repositories Blackbox can see.
    install_url: str | None


class ApiKeyOut(BaseModel):
    # Shown once. Only its hash is stored.
    key: str


class PostmortemOut(BaseModel):
    markdown: str
    sources: list[Source]
    written_by: Literal["ai", "template"]
    model: str | None
    while_open: bool
    created_at: datetime
    # True if writing it again could give a better report.
    can_rewrite: bool
