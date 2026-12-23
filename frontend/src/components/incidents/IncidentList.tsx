"use client";

import Link from "next/link";
import { FailedMessage, WaitingMessage } from "@/components/ServerStates";
import { useIncidents } from "@/hooks/useIncidents";
import { useProjectId } from "@/hooks/useProjectId";
import { formatMoment, plural } from "@/lib/time";

export function IncidentList() {
  const project = useProjectId();
  const { data, isError, refetch, dataUpdatedAt } = useIncidents(project);
  return (
    <>
      <div className="pt-6 pb-8 sm:pt-10">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Incidents</h1>
        <p className="mt-3 max-w-xl leading-relaxed">
          Each time one kind of error happened far more often than normal, newest first.
        </p>
      </div>
      {!data ? (
        isError ? (
          <FailedMessage title="The incidents couldn’t be loaded" onRetry={() => refetch()} />
        ) : (
          <WaitingMessage what="the incidents" />
        )
      ) : data.incidents.length === 0 ? (
        <>
          <p className="font-bold">No incidents so far</p>
          <p className="mt-1 max-w-md text-sm text-faded">
            One opens by itself when at least 5 errors of the same kind arrive within a minute and that isn’t normal.
          </p>
        </>
      ) : (
        <ul className="border-t border-grid">
          {data.incidents.map((incident) => {
            const open = incident.status === "open";
            const suspect = incident.suspects[0];
            return (
              <li key={incident.id} className="relative border-b border-grid py-4 pl-5 hover:bg-sheet">
                <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1.5 ${open ? "bg-alarm" : ""}`} />
                <Link href={`/p/${project}/incidents/${incident.id}`} className="font-bold break-words after:absolute after:inset-0">
                  {incident.error_type}
                </Link>
                <span className={`ml-3 text-sm ${open ? "font-bold text-alarm-ink" : "text-faded"}`}>
                  {open ? "Open" : "Resolved"}
                </span>
                <p className="mt-0.5 text-sm text-faded">
                  {formatMoment(Date.parse(incident.started_at), dataUpdatedAt)}, {plural(incident.error_count, "error")}
                </p>
                <p className="mt-0.5 text-sm break-words">
                  {suspect ? `Most likely cause: ${suspect.title}` : "No recent change explains it"}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
