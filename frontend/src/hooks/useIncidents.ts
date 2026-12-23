import { useQuery } from "@tanstack/react-query";
import { fetchIncident, fetchIncidentErrors, fetchIncidents } from "@/services/incidents";
import { REFRESH_MS } from "./useTimeline";

export function useIncidents(project: string) {
  return useQuery({
    queryKey: ["incidents", "of", project],
    queryFn: ({ signal }) => fetchIncidents(project, signal),
    refetchInterval: REFRESH_MS,
  });
}

/** One incident. Refreshed while it's open; a resolved one no longer changes. */
export function useIncident(id: string) {
  return useQuery({
    queryKey: ["incidents", id],
    queryFn: ({ signal }) => fetchIncident(id, signal),
    refetchInterval: (query) => (query.state.data?.status === "resolved" ? false : REFRESH_MS),
  });
}

/** Errors over time around an incident. Refreshed while `live`. */
export function useIncidentErrors(id: string, live: boolean) {
  return useQuery({
    queryKey: ["incidents", id, "errors"],
    queryFn: ({ signal }) => fetchIncidentErrors(id, signal),
    refetchInterval: live ? REFRESH_MS : false,
  });
}
