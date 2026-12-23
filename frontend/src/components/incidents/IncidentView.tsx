"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { FailedMessage, WaitingMessage } from "@/components/ServerStates";
import { useIncident, useIncidentErrors } from "@/hooks/useIncidents";
import { formatDuration, formatMoment, formatRate, plural } from "@/lib/time";
import { ApiError, type Incident, type TimelineEvent } from "@/services/api";
import { ErrorChart } from "./ErrorChart";
import { PostmortemSection } from "./PostmortemSection";
import { SuspectList } from "./SuspectList";

export function IncidentView() {
  const { project, id } = useParams<{ project: string; id: string }>();
  const { data: incident, error, refetch, dataUpdatedAt } = useIncident(id);
  const errors = useIncidentErrors(id, incident?.status === "open");

  if (!incident) {
    // 404: no such incident. 422: the address isn't even a valid id.
    const missing = error instanceof ApiError && [404, 422].includes(error.status);
    return (
      <div className="pt-10">
        {missing ? (
          <>
            <h1 className="text-2xl font-bold">This incident doesn’t exist</h1>
            <Link href={`/p/${project}/incidents`} className="mt-3 inline-block py-2 underline underline-offset-4">
              See all incidents
            </Link>
          </>
        ) : error ? (
          <FailedMessage title="The incident couldn’t be loaded" onRetry={() => refetch()} />
        ) : (
          <WaitingMessage what="the incident" />
        )}
      </div>
    );
  }

  return (
    <article>
      <IncidentHeader incident={incident} now={dataUpdatedAt} />

      <Section title="What changed before it broke">
        <SuspectList suspects={incident.suspects} />
      </Section>

      <Section title="Report">
        <PostmortemSection incidentId={incident.id} />
      </Section>

      <Section title="Errors per minute">
        {errors.data ? (
          <ErrorChart data={errors.data} incident={incident} />
        ) : errors.isError ? (
          <FailedMessage title="The chart couldn’t be loaded" onRetry={() => errors.refetch()} />
        ) : (
          <div className="flex h-72 items-center">
            <WaitingMessage what="the chart" />
          </div>
        )}
      </Section>

      {errors.data?.example && (
        <Section title="The first error">
          <ErrorExample event={errors.data.example} />
        </Section>
      )}
    </article>
  );
}

function IncidentHeader({ incident, now }: { incident: Incident; now: number }) {
  const started = Date.parse(incident.started_at);
  const lasted = formatDuration(Date.parse(incident.last_error_at) - started);
  const open = incident.status === "open";
  return (
    <header className={`mt-6 border-l-[6px] pl-5 sm:mt-10 ${open ? "border-alarm" : "border-deploy"}`}>
      <p role="status" className={`font-bold ${open ? "text-alarm-ink" : "text-deploy"}`}>
        {open ? "Open incident" : "Resolved incident"}
      </p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight break-words sm:text-5xl">{incident.error_type}</h1>
      <p className="mt-3 max-w-2xl leading-relaxed">
        {plural(incident.error_count, "error")} in {lasted}, starting{" "}
        <time dateTime={incident.started_at}>{lowerFirst(formatMoment(started, now))}</time>.{" "}
        Normally there are {formatRate(incident.baseline_per_minute)}.
        {incident.resolved_at && " It ended after 5 minutes without errors."}
      </p>
    </header>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="mb-4 text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function ErrorExample({ event }: { event: TimelineEvent }) {
  // Any app can send events, so check each value before showing it.
  const { message, endpoint, files } = event.payload;
  const trace = Array.isArray(files) ? files.filter((file) => typeof file === "string") : [];
  return (
    <dl className="grid gap-x-6 gap-y-1 text-sm break-words sm:grid-cols-[9rem_1fr] [&>dd]:mb-2 [&>dt]:text-faded">
      {typeof message === "string" && (
        <>
          <dt>Message</dt>
          <dd>{message}</dd>
        </>
      )}
      {typeof endpoint === "string" && (
        <>
          <dt>Happened during</dt>
          <dd>{endpoint}</dd>
        </>
      )}
      {trace.length > 0 && (
        <>
          <dt>Raised in</dt>
          <dd>{trace[0]}</dd>
        </>
      )}
      {trace.length > 1 && (
        <>
          <dt>Called from</dt>
          <dd>{trace.slice(1).join(", ")}</dd>
        </>
      )}
    </dl>
  );
}

const lowerFirst = (text: string) => (/^(Today|Yesterday)/.test(text) ? text[0].toLowerCase() + text.slice(1) : text);
