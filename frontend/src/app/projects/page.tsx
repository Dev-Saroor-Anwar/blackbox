import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import { ProjectList } from "@/components/projects/ProjectList";

export const metadata: Metadata = { title: "Your repositories" };

export default function ProjectsPage() {
  return (
    <AppShell>
      <ProjectList />
    </AppShell>
  );
}
