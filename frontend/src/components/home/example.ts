import type { Entry } from "@/lib/timeline";

// A fixed local time, so the server and the browser write the same text.
const at = (hours: number, minutes: number, seconds: number) =>
  new Date(2026, 0, 1, hours, minutes, seconds).getTime();

/** The story of one outage, for the first page. */
export const EXAMPLE_ENTRIES: Entry[] = [
  {
    id: "example-incident",
    lane: "error",
    kind: "incident",
    time: at(14, 32, 9),
    incident: {
      id: "example",
      status: "open",
      error_type: "PaymentTimeout",
      started_at: "2026-01-01T14:32:06Z",
      last_error_at: "2026-01-01T14:36:06Z",
      detected_at: "2026-01-01T14:32:09Z",
      resolved_at: null,
      error_count: 184,
      baseline_per_minute: 0.05,
      threshold_per_minute: 5,
      suspects: [
        {
          event_id: "example-commit",
          kind: "commit",
          title: "Reduce payment timeout",
          sha: null,
          author: null,
          url: null,
          files: [],
          deployed_at: null,
          score: 93,
          reasons: [],
          simulated: false,
        },
      ],
    },
  },
  {
    id: "example-error",
    lane: "error",
    kind: "error",
    time: at(14, 32, 6),
    lastMs: at(14, 36, 6),
    type: "PaymentTimeout",
    count: 184,
    message: "No answer from the payment provider",
    file: "app/payment.py",
    endpoint: "POST /checkout",
  },
  {
    id: "example-deploy",
    lane: "deploy",
    kind: "deploy",
    time: at(14, 31, 58),
    state: "success",
    sha: "4b286eb",
    environment: "production",
    tookMs: 42_000,
    simulated: false,
  },
  {
    id: "example-tests",
    lane: "ci",
    kind: "ci",
    time: at(14, 30, 51),
    workflow: "Tests",
    result: "success",
    sha: "4b286eb",
    url: null,
  },
  {
    id: "example-commit",
    lane: "commit",
    kind: "commit",
    time: at(14, 30, 12),
    title: "Reduce payment timeout",
    author: "Riya",
    sha: "4b286eb",
    url: null,
    files: ["app/payment.py"],
    simulated: false,
  },
];
