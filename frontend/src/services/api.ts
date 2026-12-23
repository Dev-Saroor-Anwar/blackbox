import type { components } from "@/types/api";

export type TimelineEvent = components["schemas"]["EventOut"];
export type Incident = components["schemas"]["IncidentOut"];

export type Suspect = components["schemas"]["Suspect"];
export type IncidentErrors = components["schemas"]["IncidentErrorsOut"];

export type Postmortem = components["schemas"]["PostmortemOut"];

export type Project = components["schemas"]["ProjectOut"];

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`The API answered with status ${status}`);
    this.name = "ApiError";
  }
}

/** Paths go through /api, which next.config.ts forwards to the backend. */
async function request<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, { ...init, headers: { Accept: "application/json" } });
  if (!response.ok) throw new ApiError(response.status);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const apiGet = <T>(path: string, signal?: AbortSignal) => request<T>(path, { signal });
export const apiPost = <T>(path: string) => request<T>(path, { method: "POST" });
