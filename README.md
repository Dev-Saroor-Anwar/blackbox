# Blackbox — incident flight recorder

Blackbox puts a codebase's commits, CI runs, deploys and errors on one timeline, spots error spikes, points to the change that most likely caused them, and drafts the postmortem.

> 🚧 In progress. Demo GIF and live link coming at the end of the build.

## Stack

| Layer | Tool |
|---|---|
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic — managed with **uv** |
| Database | PostgreSQL 16 |
| Queue | Redis 7 (+ RQ, from Day 4) |
| Frontend | Next.js + Tailwind — managed with **pnpm** (from Day 8) |

## Run it locally

Prerequisites: [Docker Desktop](https://www.docker.com/products/docker-desktop/), [uv](https://docs.astral.sh/uv/), Git.

```bash
# 1. Start Postgres (port 5433) and Redis (port 6379)
docker compose up -d

# 2. Backend
cp .env.example .env
cd backend
uv sync                      # installs Python + dependencies
uv run alembic upgrade head  # creates the events table
uv run uvicorn app.main:app --reload
```

Open http://localhost:8000/health → `{"status":"ok","database":"up"}`
API docs: http://localhost:8000/docs

### Tests and lint

```bash
cd backend
uv run pytest
uv run ruff check .
```

## Project layout

```
blackbox/
├── docker-compose.yml       Postgres + Redis for local development
├── infra/postgres-init/     creates the test database on first start
├── backend/
│   ├── app/
│   │   ├── main.py          creates the FastAPI app and adds the routes
│   │   ├── routes/          HTTP endpoints (health, events)
│   │   ├── services/        the logic behind them (saving events, building the timeline)
│   │   ├── schemas.py       request and response shapes
│   │   ├── models.py        the unified `events` table
│   │   ├── deps.py          shared FastAPI dependencies (database session)
│   │   ├── config.py        settings from environment variables
│   │   └── db.py            database engine and sessions
│   ├── migrations/          Alembic database migrations
│   └── tests/
└── frontend/                Next.js app (Day 8)
```

## API

| Method | Path | What it does |
|---|---|---|
| GET | `/health` | `{"status":"ok","database":"up"}` when the API and database are working |
| POST | `/events` | Records one event. `201` when new, `200` with the stored event when it was already received |
| GET | `/timeline` | Events in the order they happened. Optional `?from=`, `?to=` (ISO times with timezone), `?source=` (repeatable), `?limit=` (1–1000, default 500) |

Try it:

```bash
curl -X POST http://localhost:8000/events -H "content-type: application/json" \
  -d '{"source":"github","type":"commit","occurred_at":"2026-12-19T10:30:00Z","external_id":"abc123","payload":{"files":["payment.py"]}}'

curl "http://localhost:8000/timeline?from=2026-12-19T00:00:00Z"
```

All times are returned in UTC.

## Design notes

**One events table for every source.** Commits, CI runs, deploys and errors are all stored as rows with `source`, `type`, `occurred_at`, `external_id` and a JSONB `payload`. The timeline is a single query, and a new source needs no schema change.

**Duplicates are stored once.** `(source, external_id)` is unique, and `POST /events` uses a single `INSERT … ON CONFLICT DO NOTHING`, so if GitHub delivers the same webhook twice (even at the same moment) it is stored once and the repeat gets the existing event back.

**Two timestamps.** `occurred_at` is when it happened (the timeline sorts by this); `received_at` is when Blackbox heard about it, since events can arrive late or out of order.
