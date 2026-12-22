from fastapi import FastAPI

from app.routes import events, health, incidents, webhooks

app = FastAPI(title="Blackbox", description="Incident flight recorder", version="0.1.0")

app.include_router(health.router)
app.include_router(events.router)
app.include_router(incidents.router)
app.include_router(webhooks.router)
