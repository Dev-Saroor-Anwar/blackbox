"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Fragment, useMemo } from "react";
import { useAddressTarget } from "@/hooks/useAddressTarget";
import { useIncidents } from "@/hooks/useIncidents";
import { useProjectId } from "@/hooks/useProjectId";
import { useTimeline } from "@/hooks/useTimeline";
import { formatClock, formatDuration } from "@/lib/time";
import { buildEntries, groupByDay, type Lane, LANES } from "@/lib/timeline";
import { TIMELINE_LIMIT } from "@/services/timeline";
import { LaneFilter } from "./LaneFilter";
import { RecorderStrip } from "./RecorderStrip";
import { TimelineEntry } from "./TimelineEntry";
import { TimelineEmpty, TimelineFailed, TimelineFilteredOut, TimelineWaiting } from "./TimelineStates";

/** A stretch with no events longer than this is pointed out. */
const QUIET_MS = 60 * 60 * 1000;

export function TimelineView() {
  const project = useProjectId();
  const timeline = useTimeline(project);
  const incidents = useIncidents(project);
  const pathname = usePathname();
  const params = useSearchParams();

  // Filters live in the address (?hide=ci,deploy), so a filtered view can be shared.
  const hiddenParam = params.get("hide") ?? "";
  const hidden = useMemo(
    () => new Set(LANES.filter((lane) => hiddenParam.split(",").includes(lane))),
    [hiddenParam],
  );
  function setHidden(next: Set<Lane>) {
    const query = next.size > 0 ? `?hide=${[...next].join(",")}` : "";
    window.history.replaceState(null, "", `${pathname}${query}`);
  }
  function toggle(lane: Lane) {
    const next = new Set(hidden);
    if (!next.delete(lane)) next.add(lane);
    setHidden(next);
  }

  const events = timeline.data?.events;
  const incidentList = incidents.data?.incidents;
  const entries = useMemo(() => buildEntries(events ?? [], incidentList ?? []), [events, incidentList]);
  const days = groupByDay(
    entries.filter((entry) => !hidden.has(entry.lane)),
    timeline.dataUpdatedAt,
  );
  const target = useAddressTarget(entries.length > 0);
  const open = incidentList?.filter((incident) => incident.status === "open") ?? [];

  return (
    <>
      <div className="pt-6 pb-8 sm:pt-10">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Timeline</h1>
        <p className="mt-3 max-w-xl leading-relaxed">
          Every commit, test run, deploy and error, newest first. When errors jump, Blackbox points to the change
          that most likely caused them.
        </p>
        {/* Announced to screen readers when it changes. */}
        <p role="status" className={`mt-3 font-bold ${open.length > 0 ? "text-alarm-ink" : "text-deploy"}`}>
          {incidentList &&
            (open.length > 0
              ? `Something is broken: ${open.map((incident) => incident.error_type).join(", ")}`
              : "Nothing is broken right now")}
        </p>
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <LaneFilter hidden={hidden} onToggle={toggle} />
        {events && (
          <p className={`text-sm ${timeline.isError ? "font-bold text-alarm-ink" : "text-faded"}`}>
            {timeline.isError
              ? `Can’t reach the server. Showing what was known at ${formatClock(timeline.dataUpdatedAt)}.`
              : "Updates every 5 seconds"}
          </p>
        )}
      </div>

      {!events ? (
        timeline.isError ? (
          <TimelineFailed onRetry={() => timeline.refetch()} />
        ) : (
          <TimelineWaiting />
        )
      ) : entries.length === 0 ? (
        <TimelineEmpty project={project} />
      ) : days.length === 0 ? (
        <TimelineFilteredOut onShowAll={() => setHidden(new Set())} />
      ) : (
        days.map((day) => (
          <section key={day.label} aria-label={day.label}>
            <div className="flex gap-3 sm:gap-6">
              <span className="hidden w-18 shrink-0 sm:block" />
              <RecorderStrip />
              <h2 className="pt-6 pb-2 text-xl font-bold">{day.label}</h2>
            </div>
            <ol>
              {day.entries.map((entry, index) => {
                const newer = day.entries[index - 1];
                const quiet = newer ? newer.time - entry.time : 0;
                return (
                  <Fragment key={entry.id}>
                    {quiet > QUIET_MS && (
                      <li className="flex gap-3 text-sm text-faded sm:gap-6">
                        <span className="hidden w-18 shrink-0 sm:block" />
                        <RecorderStrip />
                        <span className="py-4">Quiet for {formatDuration(quiet)}</span>
                      </li>
                    )}
                    <TimelineEntry entry={entry} project={project} marked={entry.id === target} />
                  </Fragment>
                );
              })}
            </ol>
          </section>
        ))
      )}
      {events?.length === TIMELINE_LIMIT && (
        <p className="mt-6 text-sm text-faded">Showing the newest {TIMELINE_LIMIT} events.</p>
      )}
    </>
  );
}
