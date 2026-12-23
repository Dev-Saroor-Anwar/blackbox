import type { components } from "@/types/api";
import { apiGet } from "./api";

/** The newest events the page shows. Older ones stay in the database. */
export const TIMELINE_LIMIT = 500;

export function fetchTimeline(project: string, signal?: AbortSignal) {
  return apiGet<components["schemas"]["TimelineOut"]>(
    `/timeline?project=${encodeURIComponent(project)}&order=desc&limit=${TIMELINE_LIMIT}`,
    signal,
  );
}
