import type { components } from "@/types/api";
import { apiGet } from "./api";

export function fetchIncidents(project: string, signal?: AbortSignal) {
  return apiGet<components["schemas"]["IncidentsOut"]>(
    `/incidents?project=${encodeURIComponent(project)}`,
    signal,
  );
}

export function fetchIncident(id: string, signal?: AbortSignal) {
  return apiGet<components["schemas"]["IncidentOut"]>(`/incidents/${encodeURIComponent(id)}`, signal);
}

export function fetchIncidentErrors(id: string, signal?: AbortSignal) {
  return apiGet<components["schemas"]["IncidentErrorsOut"]>(
    `/incidents/${encodeURIComponent(id)}/errors`,
    signal,
  );
}
