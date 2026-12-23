import type { components } from "@/types/api";

export type TimelineEvent = components["schemas"]["EventOut"];
export type Incident = components["schemas"]["IncidentOut"];

export type Suspect = components["schemas"]["Suspect"];
export type IncidentErrors = components["schemas"]["IncidentErrorsOut"];

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`The API answered with status ${status}`);
    this.name = "ApiError";
  }
}

/** GET a JSON endpoint. Paths go through /api, which next.config.ts forwards to the backend. */
export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api${path}`, { signal, headers: { Accept: "application/json" } });
  if (!response.ok) throw new ApiError(response.status);
  return (await response.json()) as T;
}
