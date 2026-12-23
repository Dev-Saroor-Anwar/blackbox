import type { components } from "@/types/api";
import { apiGet, apiPost, type Project } from "./api";

export const fetchMe = (signal?: AbortSignal) => apiGet<components["schemas"]["MeOut"]>("/me", signal);
export const logOut = () => apiPost<void>("/auth/logout");

export const fetchProjects = (signal?: AbortSignal) =>
  apiGet<components["schemas"]["ProjectsOut"]>("/projects", signal);
export const fetchProject = (id: string, signal?: AbortSignal) =>
  apiGet<Project>(`/projects/current?project=${encodeURIComponent(id)}`, signal);
export const createKey = (projectId: string) =>
  apiPost<components["schemas"]["ApiKeyOut"]>(`/projects/${encodeURIComponent(projectId)}/key`);

/** Logging in is a real page visit, not a fetch: the browser has to go to GitHub and back. */
export const loginHref = (next = "/projects") => `/api/auth/login?next=${encodeURIComponent(next)}`;
