import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createKey, fetchMe, fetchProject, fetchProjects, logOut } from "@/services/account";

export const useMe = () =>
  useQuery({ queryKey: ["me"], queryFn: ({ signal }) => fetchMe(signal), staleTime: 60_000 });

export const useProjects = () =>
  useQuery({ queryKey: ["projects"], queryFn: ({ signal }) => fetchProjects(signal) });

export const useProject = (id: string) =>
  useQuery({ queryKey: ["projects", id], queryFn: ({ signal }) => fetchProject(id, signal), staleTime: 60_000 });

export const useLogOut = () =>
  useMutation({
    mutationFn: logOut,
    // A full page load, so nothing private stays in memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    onSuccess: () => window.location.assign("/"),
  });

export function useCreateKey(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => createKey(projectId),
    onSuccess: () => client.invalidateQueries({ queryKey: ["projects"] }),
  });
}
