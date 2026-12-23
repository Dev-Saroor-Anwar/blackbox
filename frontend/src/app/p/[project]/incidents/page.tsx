import type { Metadata } from "next";
import { IncidentList } from "@/components/incidents/IncidentList";

export const metadata: Metadata = { title: "Incidents" };

export default function IncidentsPage() {
  return <IncidentList />;
}
