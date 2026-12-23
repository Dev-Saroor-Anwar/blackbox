"use client";

import { ArrowRight, CircleCheck, EyeOff, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { FailedMessage, WaitingMessage } from "@/components/ServerStates";
import { TimelineEntry } from "@/components/timeline/TimelineEntry";
import { button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/Card";
import { useProject } from "@/hooks/useAccount";
import { useIncidents } from "@/hooks/useIncidents";
import { useProjectId } from "@/hooks/useProjectId";
import { useTimeline } from "@/hooks/useTimeline";
import { countLastDay } from "@/lib/overview";
import { formatMoment, plural } from "@/lib/time";
import { buildEntries } from "@/lib/timeline";
import type { Incident } from "@/services/api";
import { TIMELINE_LIMIT } from "@/services/timeline";
import { GettingStarted } from "./GettingStarted";

const RECENT = 5;

export function OverviewView() {
  const project = useProjectId();
  const timeline = useTimeline(project);
  const incidents = useIncidents(project);
  const events = timeline.data?.events;
  const list = incidents.data?.incidents;
  const { data: details } = useProject(project);
  // An open incident is already at the top of the page, so it isn't repeated below.
  const entries = useMemo(
    () =>
      buildEntries(events ?? [], list ?? []).filter(
        (entry) => entry.kind !== "incident" || entry.incident.status !== "open",
      ),
    [events, list],
  );

  if (!events || !list) {
    const failed = (timeline.isError && !events) || (incidents.isError && !list);
    return (
      <>
        <PageHeader title="Overview" />
        <Card>
          {failed ? (
            <FailedMessage
              title="The overview couldn’t be loaded"
              onRetry={() => {
                timeline.refetch();
                incidents.refetch();
              }}
            />
          ) : (
            <WaitingMessage what="the overview" />
          )}
        </Card>
      </>
    );
  }

  const now = timeline.dataUpdatedAt;
  const counts = countLastDay(events, now);
  // With the list cut off at its limit, a day may hold more than we can see.
  const more = events.length === TIMELINE_LIMIT ? "+" : "";
  return (
    <>
      <PageHeader title="Overview" />
      <Status
        incidents={list}
        project={project}
        now={now}
        watching={project === "demo" || details?.has_key !== false}
      />
      {project !== "demo" && <GettingStarted project={project} events={events} />}

      <h2 className="mt-8 mb-3 text-sm font-medium text-faded">Last 24 hours</h2>
      <dl className="grid grid-cols-3 gap-3">
        {[
          { name: "Commits", count: counts.commits },
          { name: "Deploys", count: counts.deploys },
          { name: "Errors", count: counts.errors },
        ].map(({ name, count }) => (
          <Card key={name} className="flex flex-col-reverse px-4 py-3.5">
            <dt className="text-sm text-faded">{name}</dt>
            <dd className="text-2xl font-semibold">
              {count.toLocaleString("en")}
              {more}
            </dd>
          </Card>
        ))}
      </dl>

      <div className="mt-8 mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-faded">Recent activity</h2>
        {entries.length > 0 && (
          <Link
            href={`/p/${project}/timeline`}
            className="inline-flex min-h-8 items-center gap-1 text-sm font-medium text-brand hover:text-brand-dark"
          >
            Full timeline <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        )}
      </div>
      <Card>
        {entries.length === 0 ? (
          <p className="px-5 py-10 text-center text-faded">
            Nothing yet. The next commit you push appears here within a few seconds.
          </p>
        ) : (
          <ol className="divide-y divide-grid">
            {entries.slice(0, RECENT).map((entry) => (
              <TimelineEntry key={entry.id} entry={entry} project={project} now={now} />
            ))}
          </ol>
        )}
      </Card>
    </>
  );
}

/** The first thing people want to know: is everything all right? */
function Status({
  incidents,
  project,
  now,
  watching,
}: {
  incidents: Incident[];
  project: string;
  now: number;
  watching: boolean;
}) {
  const open = incidents.filter((incident) => incident.status === "open");
  const latest = open[0] ?? incidents[0];
  // Without error reports we can't know that all is well, so we must not say so.
  if (!watching && !latest)
    return (
      <Card className="flex items-center gap-4 px-5 py-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-paper text-faded">
          <EyeOff className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0" role="status">
          <p className="text-lg font-semibold">Not watching for errors yet</p>
          <p className="text-sm text-faded">
            Finish setting up, and Blackbox tells you here when something breaks.
          </p>
        </div>
      </Card>
    );
  if (open.length === 0)
    return (
      <Card className="flex flex-wrap items-center gap-4 px-5 py-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-deploy-soft text-deploy">
          <CircleCheck className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 basis-60" role="status">
          <p className="text-lg font-semibold">Everything looks fine</p>
          <p className="text-sm text-faded">
            {latest
              ? `The last incident was ${lower(formatMoment(Date.parse(latest.started_at), now))}.`
              : "No incidents so far."}
          </p>
        </div>
        {latest && (
          <Link href={`/p/${project}/incidents/${latest.id}`} className={button.secondary}>
            See the last incident
          </Link>
        )}
      </Card>
    );
  const cause = latest.suspects[0];
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-xl border border-alarm/30 bg-alarm-soft px-5 py-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-alarm-ink text-white">
        <TriangleAlert className="size-6" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 basis-60" role="status">
        <p className="text-lg font-semibold break-words">
          {open.length === 1
            ? `Something is broken: ${latest.error_type}`
            : `${open.length} things are broken`}
        </p>
        <p className="text-sm break-words">
          {plural(latest.error_count, "error")} so far.{" "}
          {cause ? `Most likely caused by “${cause.title}”.` : "No recent change explains it."}
        </p>
      </div>
      <Link href={`/p/${project}/incidents/${latest.id}`} className={button.primary}>
        See what happened
      </Link>
    </div>
  );
}

const lower = (text: string) => text.replace(/^(Today|Yesterday)/, (word) => word.toLowerCase());
