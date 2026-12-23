import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { makeErrors, makeIncident, makePostmortem, makeProject, sampleEvents } from "./data";

/** A fake API for tests. Override a route in one test with `server.use(...)`. */
export const server = setupServer(
  http.get("*/api/me", () => HttpResponse.json({ user: { login: "riya", avatar_url: null }, login_enabled: true })),
  http.get("*/api/projects/current", () => HttpResponse.json(makeProject())),
  http.get("*/api/projects", () =>
    HttpResponse.json({ projects: [makeProject()], install_url: "https://github.com/apps/x/installations/new" }),
  ),
  http.post("*/api/projects/:id/key", () => HttpResponse.json({ key: "bbx_secret" })),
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
