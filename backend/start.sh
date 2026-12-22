#!/bin/sh
# Container entrypoint: migrate the database, optionally start the worker, then serve the API.
set -e

alembic upgrade head

# On Render's free plan there is no separate worker service, so the worker runs in the
# same container as the API. If it ever crashes it is restarted after 5 seconds.
if [ "$RUN_WORKER_IN_WEB" = "true" ]; then
  # Pick up any incident that was still open when the service last stopped or slept.
  python -c "from app.queue import get_queue; from app.workers.tasks import request_incident_check; request_incident_check(get_queue())" || true
  (
    while true; do
      rq worker events --url "$REDIS_URL" --with-scheduler || true
      echo "worker exited, restarting in 5s" >&2
      sleep 5
    done
  ) &
fi

exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --proxy-headers
