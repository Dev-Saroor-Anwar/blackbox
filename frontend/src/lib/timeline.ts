import type { Incident, TimelineEvent } from "@/services/api";
import { formatDay } from "./time";

/**
 * Turns raw events into what a person wants to read:
 * - a deploy's "created", "in progress" and "success" events become one entry
 * - errors of the same type in a burst become one entry with a count
 * - incidents are placed among the events, at the moment they were noticed
 */

export const LANES = ["commit", "ci", "deploy", "error"] as const;
export type Lane = (typeof LANES)[number];

export type Entry = { id: string; lane: Lane; time: number } & (
  | {
      kind: "commit";
      title: string;
      author: string | null;
      sha: string | null;
      url: string | null;
      files: string[];
      simulated: boolean;
    }
  | { kind: "ci"; workflow: string; result: string; sha: string | null; url: string | null }
  | {
      kind: "deploy";
      state: string;
      sha: string | null;
      environment: string | null;
      tookMs: number | null;
      simulated: boolean;
    }
  | {
      kind: "error";
      type: string;
      count: number;
      lastMs: number;
      message: string | null;
      file: string | null;
      endpoint: string | null;
    }
  | { kind: "incident"; incident: Incident }
);

/** Errors of one type further apart than this start a new entry. */
const BURST_GAP_MS = 60_000;

// Any app can send events, so payload values are checked instead of trusted.
const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);
const list = (value: unknown) =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
/** Only web links: a "javascript:" address in a payload must never become clickable. */
const link = (value: unknown) => {
  const url = text(value);
  return url && /^https?:\/\//.test(url) ? url : null;
};

const timeOf = (event: TimelineEvent) => Date.parse(event.occurred_at);

/** Takes events newest first, as the API returns them, and keeps that order. */
export function buildEntries(events: TimelineEvent[], incidents: Incident[]): Entry[] {
  const entries: Entry[] = [];
  const deploys = new Map<string, Extract<Entry, { kind: "deploy" }>>();
  const bursts = new Map<string, Extract<Entry, { kind: "error" }>>();

  for (const event of events) {
    const { payload } = event;
    const time = timeOf(event);

    if (event.source === "deploy") {
      const deployment = payload.deployment_id;
      const key = deployment == null ? event.id : `${String(payload.repo)}#${String(deployment)}`;
      const known = deploys.get(key);
      if (known) {
        // An earlier step of a deploy we've already placed at its latest step.
        known.tookMs = known.time - time;
        continue;
      }
      const entry = {
        id: event.id,
        lane: "deploy" as const,
        kind: "deploy" as const,
        time,
        state: event.type.replace(/^deploy_/, ""),
        sha: text(payload.sha),
        environment: text(payload.environment),
        tookMs: null,
        simulated: payload.demo === true,
      };
      deploys.set(key, entry);
      entries.push(entry);
    } else if (event.source === "error" || event.source === "alert") {
      const burst = bursts.get(event.type);
      if (burst && burst.time - time <= BURST_GAP_MS) {
        burst.count += 1;
        burst.time = time;
        burst.id = event.id;
        continue;
      }
      const entry = {
        id: event.id,
        lane: "error" as const,
        kind: "error" as const,
        time,
        lastMs: time,
        type: event.type,
        count: 1,
        message: text(payload.message),
        file: list(payload.files)[0] ?? null,
        endpoint: text(payload.endpoint),
      };
      bursts.set(event.type, entry);
      entries.push(entry);
    } else if (event.source === "ci") {
      entries.push({
        id: event.id,
        lane: "ci",
        kind: "ci",
        time,
        workflow: text(payload.workflow) ?? "Tests",
        result: event.type.replace(/^ci_/, ""),
        sha: text(payload.sha),
        url: link(payload.url),
      });
    } else {
      entries.push({
        id: event.id,
        lane: "commit",
        kind: "commit",
        time,
        title: text(payload.message)?.split("\n")[0] ?? "Commit without a message",
        author: text(payload.author),
        sha: text(payload.sha),
        url: link(payload.url),
        files: list(payload.files),
        simulated: payload.demo === true,
      });
    }
  }

  // Leave out incidents older than the oldest event shown, or they'd float with no context.
  const oldest = events.length > 0 ? timeOf(events[events.length - 1]) : Infinity;
  for (const incident of incidents) {
    const time = Date.parse(incident.detected_at);
    if (time >= oldest) entries.push({ id: incident.id, lane: "error", kind: "incident", time, incident });
  }

  // Sorting keeps the API's order for equal times.
  return entries.sort((a, b) => b.time - a.time);
}

export type Day = { label: string; entries: Entry[] };

export function groupByDay(entries: Entry[], now: number): Day[] {
  const days: Day[] = [];
  for (const entry of entries) {
    const label = formatDay(entry.time, now);
    const current = days.at(-1);
    if (current?.label === label) current.entries.push(entry);
    else days.push({ label, entries: [entry] });
  }
  return days;
}
