import type { components } from "@/types/api";
import { apiGet } from "./api";

export function fetchIncidents(signal?: AbortSignal) {
  return apiGet<components["schemas"]["IncidentsOut"]>("/incidents", signal);
}
