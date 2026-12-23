import type { Incident, IncidentErrors, Postmortem, Project, TimelineEvent } from "@/services/api";

let next = 0;

/** An event for tests, `minute` minutes after 10:00 UTC. */
export function makeEvent(
  source: string,
  type: string,
  minute: number,
  payload: Record<string, unknown> = {},
): TimelineEvent {
  const id = `event-${++next}`;
  const occurred_at = new Date(Date.UTC(2026, 11, 22, 10, 0) + minute * 60_000).toISOString();
  return { id, source, type, occurred_at, received_at: occurred_at, external_id: id, payload };
}

export function makeIncident(overrides: Partial<Incident> = {}): Incident {
  return {
    id: "incident-1",
    status: "open",
    error_type: "PaymentTimeout",
    started_at: "2026-12-22T10:05:00Z",
    last_error_at: "2026-12-22T10:06:00Z",
    detected_at: "2026-12-22T10:05:02Z",
    resolved_at: null,
    error_count: 40,
    baseline_per_minute: 0,
    threshold_per_minute: 5,
    suspects: [
      {
        event_id: "event-x",
        kind: "commit",
        title: "Reduce payment timeout",
        sha: "abcdef1234",
        author: "Riya",
        url: null,
        files: ["shoplite/app/payment.py"],
        deployed_at: "2026-12-22T10:04:00Z",
        score: 93,
        reasons: ["Changed shoplite/app/payment.py, where the error was raised"],
        simulated: false,
      },
    ],
    ...overrides,
  };
}

/** Newest first, like the API. */
export const sampleEvents = () => [
  makeEvent("error", "PaymentTimeout", 5.05, { message: "No answer within 50 ms", files: ["shoplite/app/payment.py"] }),
  makeEvent("error", "PaymentTimeout", 5, { message: "No answer within 50 ms", files: ["shoplite/app/payment.py"] }),
  makeEvent("deploy", "deploy_success", 4, { sha: "abcdef1234", deployment_id: 7, repo: "me/shop" }),
  makeEvent("deploy", "deploy_in_progress", 3, { sha: "abcdef1234", deployment_id: 7, repo: "me/shop" }),
  makeEvent("github", "commit", 2, {
    sha: "abcdef1234",
    message: "Reduce payment timeout\n\nMakes checkout faster.",
    author: "Riya",
    files: ["shoplite/app/payment.py", "README.md"],
    url: "https://github.com/me/shop/commit/abcdef1234",
  }),
];

/** Quiet for 15 minutes, then 40 errors in one minute. */
export function makeErrors(overrides: Partial<IncidentErrors> = {}): IncidentErrors {
  return {
    bucket_minutes: 1,
    buckets: Array.from({ length: 20 }, (_, i) => ({
      start: new Date(Date.UTC(2026, 11, 22, 9, 50 + i)).toISOString(),
      errors: i === 15 ? 40 : 0,
    })),
    example: makeEvent("error", "PaymentTimeout", 5, {
      message: "No answer within 50 ms",
      files: ["shoplite/app/payment.py", "shoplite/app/main.py"],
      endpoint: "POST /checkout",
    }),
    ...overrides,
  };
}

export function makePostmortem(overrides: Partial<Postmortem> = {}): Postmortem {
  return {
    markdown:
      "# PaymentTimeout, 22 December 2026\n\n## Summary\n\nPayments failed 40 times. [1]\n\n## What to do next\n\n- Add a test for slow payments. [2]\n",
    sources: [
      { number: 1, text: "40 errors happened in 1 minute.", event_id: "event-first" },
      { number: 2, text: "The incident is still open.", event_id: null },
    ],
    written_by: "ai",
    model: "gemini-helium",
    while_open: false,
    created_at: "2026-12-22T10:07:00Z",
    can_rewrite: false,
    ...overrides,
  };
}

export function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "project-1",
    name: "riya/shop",
    private: true,
    connected: true,
    has_key: false,
    last_event_at: null,
    ...overrides,
  };
}
