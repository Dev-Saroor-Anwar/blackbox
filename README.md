# Blackbox — incident flight recorder

Blackbox puts a codebase's commits, CI runs, deploys and errors on one timeline, spots error spikes, points to the change that most likely caused them, and drafts the postmortem.

> 🚧 In progress. Demo GIF and live link coming at the end of the build.

## Stack

| Layer | Tool |
|---|---|
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic — managed with **uv** |
| Database | PostgreSQL 16 |
| Queue | Redis 7 + RQ worker (runs in Docker) |
| Frontend | Next.js, Tailwind, TanStack Query — managed with **pnpm** |

## Run it locally

Prerequisites: [Docker Desktop](https://www.docker.com/products/docker-desktop/), [uv](https://docs.astral.sh/uv/), Git.

```bash
# 1. Start Postgres (port 5433), Redis (port 6379) and the background worker
docker compose up -d --build

# 2. Backend
cp .env.example .env
cd backend
uv sync                      # installs Python + dependencies
uv run alembic upgrade head  # creates the events table
uv run uvicorn app.main:app --reload
```

Open http://localhost:8000/health → `{"status":"ok","database":"up"}`
API docs: http://localhost:8000/docs

### The website

With the backend running, in another terminal:

```bash
cd frontend
pnpm install
pnpm dev                     # http://localhost:3000
```

`pnpm test`, `pnpm lint`, `pnpm typecheck` and `pnpm build` check it. After changing the API, run `pnpm gen:api` to update the types. To look at the live data instead of your local backend, put `BLACKBOX_API_URL=https://blackbox-api-pqtw.onrender.com` in `frontend/.env.local`.

### The background worker

The worker runs in Docker (RQ workers need Linux, so this is also how it runs on Windows). It uses your local `backend/app` code:

```bash
docker compose logs -f worker     # watch jobs being processed
docker compose restart worker     # after changing backend code
```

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
│   │   ├── integrations/    turning outside data (GitHub webhooks) into events
│   │   ├── queue.py         the Redis job queue
│   │   ├── workers/         jobs the background worker runs
│   │   ├── schemas.py       request and response shapes
│   │   ├── models.py        the unified `events` table
│   │   ├── deps.py          shared FastAPI dependencies (database session)
│   │   ├── config.py        settings from environment variables
│   │   └── db.py            database engine and sessions
│   ├── migrations/          Alembic database migrations
│   └── tests/
├── shoplite/                the demo shop you can break on purpose
└── frontend/
    ├── src/app/             pages (App Router)
    ├── src/components/      shared UI, plus one folder per area (overview/, timeline/, incidents/, projects/, home/) and the building blocks in ui/
    ├── src/hooks/           data hooks (useTimeline, useIncidents)
    ├── src/services/        API calls (api.ts is the base client)
    ├── src/lib/             logic without UI (grouping events, dates)
    ├── src/types/api.ts     generated from the backend, see scripts/gen-api.mjs
    └── src/mocks/ src/test/ fake API and helpers for tests
```

## API

| Method | Path | What it does |
|---|---|---|
| GET | `/health` | `{"status":"ok","database":"up"}` when the API and database are working |
| POST | `/events` | Records one event. The `X-API-Key` header decides which project it belongs to. `201` when new, `200` with the stored event when it was already received |
| POST | `/webhooks/github` | Receives GitHub webhooks (signature checked) and answers `202` straight away; a background worker saves the events. Turns `push` into one `commit` event per commit (with the files it changed), finished `workflow_run` into `ci_<result>`, and `deployment` / `deployment_status` into `deploy_<state>`. Other kinds are acknowledged and ignored |
| GET | `/timeline` | A project's events in the order they happened. `?project=` names the project; without it you get the public demo. Optional `?from=`, `?to=` (ISO times with timezone), `?source=` (repeatable), `?limit=` (1–1000, default 500), `?order=desc` for newest first |
| GET | `/incidents` | A project's error spikes (`?project=`), newest first, each with when it started, how many errors, the normal level it was compared with, and up to 5 suspects with scores and reasons |
| GET | `/incidents/{id}` | One incident |
| GET | `/incidents/{id}/errors` | Errors over time around the incident (for the chart), and its first error as an example |
| GET | `/incidents/{id}/postmortem` | The written report, or `null` if there is none |
| POST | `/incidents/{id}/postmortem` | Writes the report (up to a minute), or returns the existing one if it can't be improved. `409` while it is being written |
| POST | `/webhooks/github-app` | The same events, from every repository our GitHub App is installed on, plus installs and removals |
| GET | `/me` | Who is logged in |
| GET | `/auth/login`, `/auth/callback` | Log in with GitHub. POST `/auth/logout` logs out |
| GET | `/projects` | The repositories you may see |
| POST | `/projects/{id}/key` | A new key for reporting errors. Shown once; the old one stops working |

Try it:

```bash
curl -X POST http://localhost:8000/events -H "content-type: application/json" \
  -d '{"source":"github","type":"commit","occurred_at":"2026-12-19T10:30:00Z","external_id":"abc123","payload":{"files":["payment.py"]}}'

curl "http://localhost:8000/timeline?from=2026-12-19T00:00:00Z"
```

All times are returned in UTC.

## ShopLite, the shop you can break

[`shoplite/`](shoplite) is a tiny shop with a switch that deploys a bad release. The bad release cuts the payment timeout in `payment.py` below what the provider needs, so every checkout fails with `PaymentTimeout`. ShopLite reports the commit, the deploy and each error to Blackbox.

With the backend running, in a second terminal:

```bash
cd shoplite
uv sync
uv run uvicorn app.main:app --port 8100 --reload
```

1. Open http://localhost:8100 and buy something: it works.
2. Open http://localhost:8100/docs → `POST /release` → send `{"bad": true}`.
3. Buy again a few times: every payment fails.
4. Open http://localhost:8000/timeline: the commit, the deploy and the errors are there in order.
5. After 5 failed payments within a minute, http://localhost:8000/incidents shows an open incident, with "Reduce payment timeout…" as the top suspect.
6. Send `{"bad": false}` to fix the shop. The incident resolves itself after 5 minutes without errors.

The commit and deploy that ShopLite reports are simulated, and marked `"demo": true` in their payload. The errors are real exceptions with real stack traces. Run its tests with `uv run pytest` inside `shoplite/`.

## Connect a GitHub repository

GitHub can't reach `localhost`, so locally we use [smee.io](https://smee.io), a free relay that forwards webhooks to your machine.

1. Put a long random value in `.env` as `GITHUB_WEBHOOK_SECRET`, then restart the server.
2. Open https://smee.io/new and copy the URL it gives you.
3. Forward it to Blackbox (keep this running in its own terminal):
   ```bash
   pnpm dlx smee-client --url https://smee.io/<your-channel> --target http://localhost:8000/webhooks/github
   ```
4. In the repository you want to watch: **Settings → Webhooks → Add webhook**
   - Payload URL: your smee URL
   - Content type: `application/json`
   - Secret: the same value as `GITHUB_WEBHOOK_SECRET`
   - Events: *Let me select individual events* → **Pushes**, **Workflow runs**, **Deployments**, **Deployment statuses**
5. GitHub sends a `ping` right away; its delivery should show a green tick and `{"status":"pong"}`. Push a commit and it appears in `/timeline`.

## Deploy (free)

The API and the worker run together in one free Render web service, with Render's free Redis. Postgres is on Neon's free plan (Render's free database expires after a while; Neon's doesn't). Everything is described in [`render.yaml`](render.yaml).

1. **Database (Neon).** Sign in at [neon.tech](https://neon.tech) with GitHub → create a project named `blackbox`, region **AWS Asia Pacific (Singapore)** → on the dashboard click **Connect**, turn **Connection pooling off**, and copy the connection string (`postgresql://…?sslmode=require`).
2. **Render.** Sign in at [render.com](https://render.com) with GitHub → **New → Blueprint** → pick this repository → when asked for `DATABASE_URL`, paste the Neon string → **Apply**. The first build takes a few minutes.
3. **Check it.** Open `https://<your-service>.onrender.com/health` → `{"status":"ok","database":"up"}`. Migrations run automatically on every deploy.
4. **Point GitHub at it.** Render → `blackbox-api` → **Environment** → copy `GITHUB_WEBHOOK_SECRET`. Then in GitHub add a second webhook (keep the smee one for local work) with Payload URL `https://<your-service>.onrender.com/webhooks/github`, content type `application/json`, that secret, and the same four events.

5. **AI reports (optional).** Create a free key at [aistudio.google.com](https://aistudio.google.com) → **Get API key**, and add it in Render → `blackbox-api` → **Environment** as `GEMINI_API_KEY`. Without it, reports are filled in from a template.
6. **The website (Vercel).** Sign in at [vercel.com](https://vercel.com) with GitHub → **Add New → Project** → import this repository → set **Root Directory** to `frontend` → **Deploy**. No settings are needed: on Vercel it uses the live API by default (`BLACKBOX_API_URL` overrides it).

Every push to `main` redeploys automatically.

**Free-plan behaviour.** The service sleeps after about 15 minutes without traffic and takes 30–60 s to wake. GitHub waits only 10 s for a webhook reply, so a delivery that arrives while it's asleep can show a red cross: open it in GitHub's *Recent Deliveries* and click **Redeliver**. The worker sleeps with the API, so queued jobs simply run when it wakes.

## Let people log in

Logging in uses a **GitHub App**. One registration covers logging in, choosing repositories and receiving their events. Without it everything else works, and the login button says it isn't set up.

1. Deploy the website first; you need its address.
2. GitHub → your profile picture → **Settings → Developer settings → GitHub Apps → New GitHub App**:
   - **GitHub App name:** anything unique, e.g. `Blackbox Recorder`
   - **Homepage URL:** `https://<your-site>.vercel.app`
   - **Callback URL:** `https://<your-site>.vercel.app/api/auth/callback`. To log in on your laptop too, add a second one: `http://localhost:3000/api/auth/callback`
   - **Request user authorization (OAuth) during installation:** off
   - **Setup URL:** `https://<your-site>.vercel.app/api/auth/login?next=/projects`, with **Redirect on update** on
   - **Webhook:** active, URL `https://<your-service>.onrender.com/webhooks/github-app`, and as secret the value of `GITHUB_APP_WEBHOOK_SECRET` from Render
   - **Repository permissions,** all **Read-only:** Actions, Contents, Deployments
   - **Subscribe to events:** Push, Workflow run, Deployment, Deployment status
   - **Where can this app be installed?** Any account
3. On the app's page, copy the **Client ID** and **generate a client secret**. The slug is the last part of its public address, `github.com/apps/<slug>`.
4. In Render → `blackbox-api` → **Environment**, set `WEBSITE_URL` (no slash at the end), `GITHUB_APP_SLUG`, `GITHUB_APP_CLIENT_ID` and `GITHUB_APP_CLIENT_SECRET`.

GitHub only sends pushes to apps with the *Contents* permission, which would also allow reading code. Blackbox never asks for code: it uses the commit titles and file names in the push message.

## Design notes

**One events table for every source.** Commits, CI runs, deploys and errors are all stored as rows with `source`, `type`, `occurred_at`, `external_id` and a JSONB `payload`. The timeline is a single query, and a new source needs no schema change.

**Duplicates are stored once.** `(source, external_id)` is unique, and `POST /events` uses a single `INSERT … ON CONFLICT DO NOTHING`, so if GitHub delivers the same webhook twice (even at the same moment) it is stored once and the repeat gets the existing event back.

**Webhooks are verified before they are read.** GitHub signs each delivery with HMAC-SHA256 of the raw body using a shared secret. Blackbox recomputes it and compares in constant time (`hmac.compare_digest`); anything unsigned or wrongly signed gets `401` and nothing is saved. If no secret is configured the endpoint refuses everything rather than trusting unsigned data.

**A commit is identified by its SHA.** The same commit pushed to two branches, or a redelivered webhook, is stored once. A CI re-run is a new event (its attempt number is part of the ID).

**The webhook answers fast and a worker does the saving.** The endpoint checks the signature and converts the payload (no database), puts the events on a Redis queue and replies `202` in about 0.1 s. An RQ worker saves them, retrying up to 3 times (after 5 s, 30 s, 2 min) if the database hiccups. Saving is idempotent, so a retried or redelivered job can't create duplicates. If Redis is down the webhook returns `503`, so GitHub marks the delivery failed and it can be redelivered.

**Writing needs a key, and a missing key fails safe.** `POST /events` checks `X-API-Key` in constant time. If no key is configured, writes are allowed only in development and refused in production, so a forgotten setting can't open the live site to fake events.

**Reporting an error never breaks the app.** ShopLite answers the customer first and reports to Blackbox afterwards. If Blackbox is unreachable the failure is only logged. Reported stack traces list only the app's own files, using the same paths as GitHub, so an error can be matched to the commit that changed that file.

**How a spike is detected.** For each error type, the last 60 seconds are compared with the 60 minutes before. More than 3 standard deviations above the average (z-score > 3), and at least 5 errors, opens an incident. Three details matter:
- Random errors averaging *m* per minute vary by about √*m* anyway, so the deviation is never taken as less than that. Otherwise a steady 10 a minute would make 11 look like an outage.
- Minutes that belong to an earlier incident are left out of the average. Otherwise one big outage would hide the next.
- An incident stays open until 5 minutes pass without errors, so an outage that stutters is one incident. A partial unique index guarantees one open incident per error type, even if two checks run at once.

**How suspects are ranked.** Every commit or deploy that went live in the 2 hours before the errors gets a score out of 100, with its reasons in plain words:

| Signal | Weight | Highest when |
|---|---|---|
| Files | 45 | it changed the file where the error was raised |
| Time | 30 | it went live just before the errors (halves every 10 minutes) |
| Deployed | 15 | the failing app reports running exactly that version |
| Size | 10 | it changed many files; 0 if it changed only docs or tests |

- The score ranks suspects. It is not a probability, and the weights are chosen by judgement, not learned from data.
- A deploy names only its newest commit, so earlier commits on the same branch count as shipped by it too. Otherwise the culprit could hide behind a harmless last commit.
- What isn't known is said ("We don't know which files it changed") and scores low, instead of being guessed.
- Suspects are worked out again on each check while the incident is open, so a webhook that arrives late still counts.

**The website answers one question first: is everything all right?** The Overview shows that, then the next thing to do. Details stay closed until someone opens them, and an incident is split into its cause, its errors and its report. If an app can't report errors yet, the Overview says it isn't watching. It never says all is fine without being able to know.

**The website groups events so people can read them.** A deploy's created, in-progress and success events become one line with how long it took. Errors of one type less than a minute apart become one line with a count. Values inside event payloads come from outside, so they are checked before use, and only `http(s)` addresses become links.

**The error chart starts at the incident.** The server counts errors in one-minute buckets lined up with the first error, so the jump is never split between two bars. Long incidents get wider buckets and are shown as an average per minute. Under the chart is a table with the same numbers, for anyone who can't use the chart.

**The AI is checked, not trusted.** Blackbox turns an incident into numbered facts, and Gemini must name the facts behind every sentence. Code then removes any claim that names no real fact or contains a number that isn't in the facts. If the summary, cause or suggestions don't survive, or the AI is down or over its limit, a template tells the same story. What this can't catch is a wrong sentence with a valid source and no numbers, so the page shows every fact next to the report and asks the reader to check it.

**One report per incident.** A finished report is stored and returned as it is, so visitors can't use up the free AI quota. It can be written again only if it was written while the incident was still open, or without the AI. A lock stops two people having it written at the same moment.

**What the AI gets.** Only the facts shown on the page: times, counts, commit titles, file names and the error message. People's names and the code itself are never sent. On Gemini's free plan Google may use what is sent to improve its products, so use a paid key for private projects.

**Repositories never mix.** Every event and incident belongs to one project, and every query names it: spikes are counted, suspects found and reports written within one project only. One function (`can_see`) decides who may see what, and the answer for "not yours" is the same as for "doesn't exist". Tests try every address as a stranger and as a visitor.

**Access comes from GitHub.** At each login Blackbox asks GitHub which repositories the person can see, and copies exactly that list. The limit: someone who loses access on GitHub keeps it here until their login expires, at most 7 days.

**What isn't stored.** GitHub's access token is used once at login and forgotten. Login tokens and project keys are stored only as hashes, so a copy of the database can't be used to log in or to send events. The login itself uses `state` and PKCE, and its cookie can't be read by scripts or sent by other websites.

**Private repositories never reach the AI.** Google may learn from what is sent on Gemini's free plan, so their reports always come from the template.

**The browser only talks to the website.** Next.js forwards `/api/*` to the backend, so no cross-origin access has to be opened on the API.

**Checks run only when needed.** Each error asks for a check, but only one can wait in the queue at a time, so 10,000 errors don't cause 10,000 checks. While an incident is open, a check is also booked every minute to notice when it ends. When all is quiet nothing runs.

**Two timestamps.** `occurred_at` is when it happened (the timeline sorts by this); `received_at` is when Blackbox heard about it, since events can arrive late or out of order.
