"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { FailedMessage, WaitingMessage } from "@/components/ServerStates";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { useIncident, useIncidentErrors } from "@/hooks/useIncidents";
import { formatDuration, formatMoment, formatRate, plural } from "@/lib/time";
import { ApiError, type Incident, type TimelineEvent } from "@/services/api";
import { ErrorChart } from "./ErrorChart";
import { PostmortemSection } from "./PostmortemSection";
import { SuspectList } from "./SuspectList";

const TABS = [
  { id: "cause", name: "Cause" },
  { id: "errors", name: "Errors" },
  { id: "report", name: "Report" },
];

export function IncidentView() {
  const { project, id } = useParams<{ project: string; id: string }>();
  const { data: incident, error, refetch, dataUpdatedAt } = useIncident(id);
  const wanted = useSearchParams().get("tab");
  const tab = TABS.find((t) => t.id === wanted)?.id ?? "cause";
  const back = (
    <Link
      href={`/p/${project}/incidents`}
      className="mb-4 inline-flex min-h-8 items-center gap-1.5 text-sm font-medium text-faded hover:text-ink"
    >
      <ArrowLeft className="size-4" aria-hidden="true" /> All incidents
    </Link>
  );

  if (!incident) {
    // 404: no such incident. 422: the address isn't even a valid id.
    const missing = error instanceof ApiError && [404, 422].includes(error.status);
    return (
      <>
        {back}
        <Card>
          {missing ? (
            <h1 className="py-10 text-center font-medium">This incident doesn’t exist</h1>
          ) : error ? (
            <FailedMessage title="The incident couldn’t be loaded" onRetry={() => refetch()} />
          ) : (
            <WaitingMessage what="the incident" />
          )}
        </Card>
      </>
    );
  }

  return (
    <article>
      {back}
      <IncidentHeader incident={incident} now={dataUpdatedAt} />
      <nav aria-label="About this incident" className="mb-5 flex gap-6 border-b border-grid">
        {TABS.map(({ id: tabId, name }) => (
          <Link
            key={tabId}
            href={
              tabId === "cause"
                ? `/p/${project}/incidents/${id}`
                : `/p/${project}/incidents/${id}?tab=${tabId}`
            }
            replace
            scroll={false}
            aria-current={tab === tabId ? "page" : undefined}
            className={`-mb-px flex min-h-11 items-center border-b-2 text-sm font-medium ${
              tab === tabId ? "border-brand text-brand" : "border-transparent text-faded hover:text-ink"
            }`}
          >
            {name}
          </Link>
        ))}
      </nav>
      {tab === "cause" && <SuspectList suspects={incident.suspects} />}
      {tab === "errors" && <ErrorsTab incident={incident} />}
      {tab === "report" && <PostmortemSection incidentId={incident.id} />}
    </article>
  );
}

function IncidentHeader({ incident, now }: { incident: Incident; now: number }) {
  const started = Date.parse(incident.started_at);
  const lasted = formatDuration(Date.parse(incident.last_error_at) - started);
  return (
    <header className="mb-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="text-2xl font-semibold tracking-tight break-words sm:text-3xl">
          {incident.error_type}
        </h1>
        {incident.status === "open" ? (
          <Badge look="bad">Happening now</Badge>
        ) : (
          <Badge look="good">Over</Badge>
        )}
      </div>
      <p className="mt-2 max-w-2xl leading-relaxed text-faded">
        This error happened {plural(incident.error_count, "time")} in {lasted}. It started{" "}
        <time dateTime={incident.started_at}>
          {formatMoment(started, now).replace(/^(Today|Yesterday)/, (word) => word.toLowerCase())}
        </time>
        . Normally there are {formatRate(incident.baseline_per_minute)}.
      </p>
    </header>
  );
}

function ErrorsTab({ incident }: { incident: Incident }) {
  const { data, isError, refetch } = useIncidentErrors(incident.id, incident.status === "open");
  if (!data)
    return (
      <Card>
        {isError ? (
          <FailedMessage title="The chart couldn’t be loaded" onRetry={() => refetch()} />
        ) : (
          <WaitingMessage what="the chart" />
        )}
      </Card>
    );
  return (
    <div className="space-y-4">
      <Card className="px-5 py-5">
        <h2 className="mb-3 font-semibold">Errors per minute</h2>
        <ErrorChart data={data} incident={incident} />
      </Card>
      {data.example && (
        <Card className="px-5 py-5">
          <h2 className="mb-3 font-semibold">What the error looks like</h2>
          <ErrorExample event={data.example} />
        </Card>
      )}
    </div>
  );
}

function ErrorExample({ event }: { event: TimelineEvent }) {
  // Any app can send events, so check each value before showing it.
  const { message, endpoint, files } = event.payload;
  const trace = Array.isArray(files) ? files.filter((file) => typeof file === "string") : [];
  const rows = [
    ["Message", typeof message === "string" ? message : null],
    ["Happened during", typeof endpoint === "string" ? endpoint : null],
    ["Came from", trace[0]],
    ["Called from", trace.slice(1).join(", ")],
  ].filter(([, value]) => value);
  if (rows.length === 0) return <p className="text-sm text-faded">The app didn’t send any details.</p>;
  return (
    <dl className="space-y-3 text-sm break-words">
      {rows.map(([name, value]) => (
        <div key={name} className="sm:flex sm:gap-6">
          <dt className="text-faded sm:w-36 sm:shrink-0">{name}</dt>
          <dd className="min-w-0">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
