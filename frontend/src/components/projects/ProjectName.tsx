"use client";

import { useProject } from "@/hooks/useAccount";
import { useProjectId } from "@/hooks/useProjectId";

export function ProjectName() {
  const id = useProjectId();
  const { data } = useProject(id);
  const name = id === "demo" ? "Demo project" : data?.name;
  if (!name) return null;
  return (
    <p className="hidden rounded-lg bg-paper px-3 py-2.5 text-sm font-medium break-words lg:mt-6 lg:block">
      {name}
      <span className="block text-xs font-normal text-faded">
        {id === "demo" ? "Open to everyone" : data?.private ? "Private" : "Public repository"}
      </span>
    </p>
  );
}
