"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { FailedMessage, WaitingMessage } from "@/components/ServerStates";
import { button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/Card";
import { useAddressTarget } from "@/hooks/useAddressTarget";
import { useIncidents } from "@/hooks/useIncidents";
import { useProjectId } from "@/hooks/useProjectId";
import { useTimeline } from "@/hooks/useTimeline";
import { formatClock } from "@/lib/time";
import { buildEntries, groupByDay, type Lane, LANES } from "@/lib/timeline";
import { TIMELINE_LIMIT } from "@/services/timeline";
import { LaneFilter } from "./LaneFilter";
import { TimelineEntry } from "./TimelineEntry";

export function TimelineView() {
  const project = useProjectId();
  const timeline = useTimeline(project);
  const incidents = useIncidents(project);
  const pathname = usePathname();
  const params = useSearchParams();

  // The filter lives in the address (?show=error), so a filtered view can be shared.
  const shown = LANES.find((lane) => lane === params.get("show")) ?? null;
  const show = (lane: Lane | null) =>
    window.history.replaceState(null, "", lane ? `${pathname}?show=${lane}` : pathname);

  const events = timeline.data?.events;
  const incidentList = incidents.data?.incidents;
  const entries = useMemo(() => buildEntries(events ?? [], incidentList ?? []), [events, incidentList]);
  const days = groupByDay(
    entries.filter((entry) => !shown || entry.lane === shown),
    timeline.dataUpdatedAt,
  );
  const target = useAddressTarget(entries.length > 0);

  return (
    <>
      <PageHeader title="Timeline">Everything that happened, newest first. It updates by itself.</PageHeader>
      <LaneFilter shown={shown} onChange={show} />
      {events && timeline.isError && (
        <p role="alert" className="mb-4 rounded-lg bg-alarm-soft px-4 py-3 text-sm text-alarm-ink">
          Can’t reach the server. This is what was known at {formatClock(timeline.dataUpdatedAt)}.
        </p>
      )}
      {!events ? (
        <Card>
          {timeline.isError ? (
            <FailedMessage title="The timeline couldn’t be loaded" onRetry={() => timeline.refetch()} />
          ) : (
            <WaitingMessage what="the timeline" />
          )}
        </Card>
      ) : entries.length === 0 ? (
        <Card className="px-5 py-10 text-center">
          <p className="font-medium">Nothing recorded yet</p>
          <p className="mt-1 text-sm text-faded">
            Push a commit to the repository, and it appears here within a few seconds.
          </p>
        </Card>
      ) : days.length === 0 ? (
        <Card className="px-5 py-10 text-center">
          <p className="font-medium">Nothing of this kind yet</p>
          <button type="button" onClick={() => show(null)} className={`mt-4 ${button.secondary}`}>
            Show everything
          </button>
        </Card>
      ) : (
        days.map((day) => (
          <section key={day.label} aria-label={day.label} className="mb-6">
            <h2 className="mb-2 text-sm font-medium text-faded">{day.label}</h2>
            <Card className="overflow-hidden">
              <ol className="divide-y divide-grid">
                {day.entries.map((entry) => (
                  <TimelineEntry
                    key={entry.id}
                    entry={entry}
                    project={project}
                    marked={entry.id === target}
                  />
                ))}
              </ol>
            </Card>
          </section>
        ))
      )}
      {events?.length === TIMELINE_LIMIT && (
        <p className="text-center text-sm text-faded">Showing the newest {TIMELINE_LIMIT} events.</p>
      )}
    </>
  );
}
