import { useQuery } from "@tanstack/react-query";
import { fetchIncidents } from "@/services/incidents";
import { REFRESH_MS } from "./useTimeline";

export function useIncidents() {
  return useQuery({
    queryKey: ["incidents"],
    queryFn: ({ signal }) => fetchIncidents(signal),
    refetchInterval: REFRESH_MS,
  });
}
