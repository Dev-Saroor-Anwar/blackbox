import { useParams } from "next/navigation";

/** The project in the address: "demo", or a project's id. */
export const useProjectId = () => useParams<{ project: string }>().project;
