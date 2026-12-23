import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { ProjectGate } from "@/components/projects/ProjectGate";

export default function ProjectLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      {/* Which project this is, is only known once there's an address. */}
      <Suspense fallback={<p className="pt-10">Loading…</p>}>
        <ProjectGate>{children}</ProjectGate>
      </Suspense>
    </AppShell>
  );
}
