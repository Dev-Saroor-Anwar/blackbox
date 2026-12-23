from fastapi import FastAPI, Request

from app.routes import auth, events, health, incidents, projects, webhooks

app = FastAPI(title="Blackbox", description="Incident flight recorder", version="0.1.0")


@app.middleware("http")
async def never_cache(request: Request, call_next):
    """Answers depend on who asks, so no browser or proxy may reuse them for someone else."""
    response = await call_next(request)
    response.headers["Cache-Control"] = "private, no-store"
    return response


app.include_router(health.router)
app.include_router(auth.router)
app.include_router(projects.router)
app.include_router(events.router)
app.include_router(incidents.router)
app.include_router(webhooks.router)
