import type { TimelineEvent } from "@/services/api";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Commits, successful deploys and errors in the last 24 hours. */
export function countLastDay(events: TimelineEvent[], now: number) {
  const recent = events.filter((event) => now - Date.parse(event.occurred_at) <= DAY_MS);
  return {
    commits: recent.filter((event) => event.source === "github").length,
    deploys: recent.filter((event) => event.type === "deploy_success").length,
    errors: recent.filter((event) => event.source === "error").length,
  };
}
