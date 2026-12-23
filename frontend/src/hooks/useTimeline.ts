import { useQuery } from "@tanstack/react-query";
import { fetchTimeline } from "@/services/timeline";

export const REFRESH_MS = 5000;

/** The newest events, refreshed every 5 seconds while the tab is visible. */
export function useTimeline(project: string) {
  return useQuery({
    queryKey: ["timeline", project],
    queryFn: ({ signal }) => fetchTimeline(project, signal),
    refetchInterval: REFRESH_MS,
  });
}
