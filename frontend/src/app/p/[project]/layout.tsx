import { Suspense } from "react";
import { ProjectShell } from "@/components/ProjectShell";
import { ProjectGate } from "@/components/projects/ProjectGate";

export default function ProjectLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProjectShell>
      {/* Which project this is, is only known once there's an address. */}
      <Suspense fallback={<p className="py-10 text-center text-faded">Loading…</p>}>
        <ProjectGate>{children}</ProjectGate>
      </Suspense>
    </ProjectShell>
  );
}
