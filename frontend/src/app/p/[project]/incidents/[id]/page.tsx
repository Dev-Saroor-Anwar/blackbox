import type { Metadata } from "next";
import { Suspense } from "react";
import { IncidentView } from "@/components/incidents/IncidentView";

export const metadata: Metadata = { title: "Incident" };

export default function IncidentPage() {
  return (
    // The view reads the incident's id from the address.
    <Suspense fallback={<p className="py-10 text-center text-faded">Loading the incident…</p>}>
      <IncidentView />
    </Suspense>
  );
}
