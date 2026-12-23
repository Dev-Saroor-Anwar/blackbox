import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/services/api";
import { fetchPostmortem, writePostmortem } from "@/services/postmortems";

/** The report of an incident, and a way to have it written. */
export function usePostmortem(incidentId: string) {
  const client = useQueryClient();
  const key = ["incidents", incidentId, "postmortem"];
  const write = useMutation({
    mutationFn: () => writePostmortem(incidentId),
    onSuccess: (report) => client.setQueryData(key, report),
  });
  // Someone else is having it written right now: keep looking until it's there.
  const elsewhere = write.error instanceof ApiError && write.error.status === 409;
  const report = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => fetchPostmortem(incidentId, signal),
    refetchInterval: (query) => (elsewhere && !query.state.data ? 3000 : false),
  });
  return {
    report,
    write: () => write.mutate(),
    writing: write.isPending || (elsewhere && !report.data),
    failed: write.isError && !elsewhere,
  };
}
