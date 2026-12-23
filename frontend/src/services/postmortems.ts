import { apiGet, apiPost, type Postmortem } from "./api";

const path = (incidentId: string) => `/incidents/${encodeURIComponent(incidentId)}/postmortem`;

/** The report, or null if none has been written yet. */
export const fetchPostmortem = (incidentId: string, signal?: AbortSignal) =>
  apiGet<Postmortem | null>(path(incidentId), signal);

/** Writes the report. Takes up to a minute; answers 409 if it's already being written. */
export const writePostmortem = (incidentId: string) => apiPost<Postmortem>(path(incidentId));
