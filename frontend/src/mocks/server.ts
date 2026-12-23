import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { makeErrors, makeIncident, makePostmortem, sampleEvents } from "./data";

/** A fake API for tests. Override a route in one test with `server.use(...)`. */
export const server = setupServer(
  http.get("*/api/timeline", () => {
    const events = sampleEvents();
    return HttpResponse.json({ events, count: events.length });
  }),
  http.get("*/api/incidents/:id/errors", () => HttpResponse.json(makeErrors())),
  http.get("*/api/incidents/:id/postmortem", () => HttpResponse.json(null)),
  http.post("*/api/incidents/:id/postmortem", () => HttpResponse.json(makePostmortem())),
  http.get("*/api/incidents/:id", () => HttpResponse.json(makeIncident())),
  http.get("*/api/incidents", () => HttpResponse.json({ incidents: [makeIncident()], count: 1 })),
);
