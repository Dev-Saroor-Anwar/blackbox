"use client";

import { ChevronRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import { FailedMessage, WaitingMessage } from "@/components/ServerStates";
import { Badge } from "@/components/ui/Badge";
import { Card, PageHeader } from "@/components/ui/Card";
import { useIncidents } from "@/hooks/useIncidents";
import { useProjectId } from "@/hooks/useProjectId";
import { formatMoment, plural } from "@/lib/time";

export function IncidentList() {
  const project = useProjectId();
  const { data, isError, refetch, dataUpdatedAt } = useIncidents(project);
  return (
    <>
      <PageHeader title="Incidents">
        An incident is a moment when errors suddenly jumped. Open one to see what caused it.
      </PageHeader>
      <Card className="overflow-hidden">
        {!data ? (
          isError ? (
            <FailedMessage title="The incidents couldn’t be loaded" onRetry={() => refetch()} />
          ) : (
            <WaitingMessage what="the incidents" />
          )
        ) : data.incidents.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <CircleCheck className="mx-auto mb-3 size-8 text-deploy" aria-hidden="true" />
            <p className="font-medium">No incidents so far</p>
            <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-faded">
              One opens by itself when the same error happens at least 5 times in a minute and that isn’t
              normal.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-grid">
            {data.incidents.map((incident) => {
              const cause = incident.suspects[0];
              return (
                <li key={incident.id} className="relative flex items-center gap-4 px-5 py-4 hover:bg-paper">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Link
                        href={`/p/${project}/incidents/${incident.id}`}
                        className="font-medium break-words after:absolute after:inset-0"
                      >
                        {incident.error_type}
                      </Link>
                      {incident.status === "open" ? (
                        <Badge look="bad">Happening now</Badge>
                      ) : (
                        <Badge look="good">Over</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm break-words">
                      {cause ? `Most likely caused by “${cause.title}”` : "No recent change explains it"}
                    </p>
                    <p className="mt-0.5 text-sm text-faded">
                      {formatMoment(Date.parse(incident.started_at), dataUpdatedAt)},{" "}
                      {plural(incident.error_count, "error")}
                    </p>
                  </div>
                  <ChevronRight className="size-5 shrink-0 text-faded" aria-hidden="true" />
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
