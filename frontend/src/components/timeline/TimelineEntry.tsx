import { CircleCheck, CircleX, GitCommitHorizontal, Rocket, TriangleAlert, Zap } from "lucide-react";
import Link from "next/link";
import { Simulated } from "@/components/Simulated";
import { button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/Disclosure";
import { formatClock, formatDay, formatDuration, plural } from "@/lib/time";
import type { Entry } from "@/lib/timeline";

/**
 * One line of the timeline: what happened, in plain words, with the details behind a click.
 * Without a `project` it's an example, so an incident has no page to link to.
 * With `now` the day is shown too, for lists that aren't grouped by day.
 */
export function TimelineEntry({
  entry,
  project,
  marked = false,
  now,
}: {
  entry: Entry;
  project?: string;
  marked?: boolean;
  now?: number;
}) {
  const { Icon, colour } = look(entry);
  const day = now ? formatDay(entry.time, now) : "Today";
  return (
    <li
      id={entry.id}
      aria-current={marked || undefined}
      className={`flex scroll-mt-24 gap-3 px-4 py-4 sm:gap-4 sm:px-5 ${marked ? "bg-brand-soft" : ""} ${entry.kind === "incident" ? "bg-alarm-soft" : ""}`}
    >
      <span className={`grid size-9 shrink-0 place-items-center rounded-full ${colour}`}>
        <Icon className="size-[18px]" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <EntryBody entry={entry} project={project} />
      </div>
      <time
        dateTime={new Date(entry.time).toISOString()}
        className="shrink-0 pt-0.5 text-right text-xs text-faded"
      >
        {day !== "Today" && <span className="block">{day}</span>}
        {formatClock(entry.time)}
      </time>
    </li>
  );
}

const isFailure = (state: string) => /fail|error|timed_out/.test(state);

function look(entry: Entry) {
  const bad = "bg-alarm-soft text-alarm-ink";
  switch (entry.kind) {
    case "commit":
      return { Icon: GitCommitHorizontal, colour: "bg-commit-soft text-commit" };
    case "ci":
      return isFailure(entry.result)
        ? { Icon: CircleX, colour: bad }
        : { Icon: CircleCheck, colour: "bg-ci-soft text-ci" };
    case "deploy":
      return { Icon: Rocket, colour: isFailure(entry.state) ? bad : "bg-deploy-soft text-deploy" };
    case "error":
      return { Icon: Zap, colour: bad };
    case "incident":
      return { Icon: TriangleAlert, colour: "bg-alarm-ink text-white" };
  }
}

function EntryBody({ entry, project }: { entry: Entry; project?: string }) {
  switch (entry.kind) {
    case "commit":
      return (
        <>
          <Title>
            {entry.title}
            {entry.simulated && <Simulated />}
          </Title>
          <Detail>{entry.author ? `Commit by ${entry.author}` : "Commit"}</Detail>
          {(entry.files.length > 0 || entry.url) && (
            <Disclosure
              label={entry.files.length > 0 ? `${plural(entry.files.length, "file")} changed` : "Details"}
            >
              <ul className="space-y-1 text-sm">
                {entry.files.map((file) => (
                  <li key={file} className="break-all">
                    {file}
                  </li>
                ))}
              </ul>
              {entry.url && <OutLink href={entry.url}>Open {entry.sha?.slice(0, 7)} on GitHub</OutLink>}
            </Disclosure>
          )}
        </>
      );
    case "ci":
      return (
        <>
          <Title>
            {entry.workflow} {CI_RESULTS[entry.result] ?? entry.result.replaceAll("_", " ")}
          </Title>
          <Detail>For version {entry.sha?.slice(0, 7) ?? "unknown"}</Detail>
          {entry.url && isFailure(entry.result) && <OutLink href={entry.url}>See why on GitHub</OutLink>}
        </>
      );
    case "deploy":
      return (
        <>
          <Title>
            {DEPLOY_STATES[entry.state] ?? `Deploy ${entry.state.replaceAll("_", " ")}`}
            {entry.simulated && <Simulated />}
          </Title>
          <Detail>
            Version {entry.sha?.slice(0, 7) ?? "unknown"}
            {entry.tookMs != null && entry.state === "success" && `, took ${formatDuration(entry.tookMs)}`}
          </Detail>
        </>
      );
    case "error":
      return (
        <>
          <Title>
            {entry.type}{" "}
            {entry.count === 1 ? "happened" : `happened ${entry.count.toLocaleString("en")} times`}
          </Title>
          {entry.count > 1 && <Detail>Within {formatDuration(entry.lastMs - entry.time)}</Detail>}
          {(entry.message || entry.file || entry.endpoint) && (
            <Disclosure label="Error details">
              <dl className="space-y-1.5 text-sm break-words [&_dt]:text-faded">
                {entry.message && (
                  <div>
                    <dt>Message</dt>
                    <dd>{entry.message}</dd>
                  </div>
                )}
                {entry.file && (
                  <div>
                    <dt>Came from</dt>
                    <dd>{entry.file}</dd>
                  </div>
                )}
                {entry.endpoint && (
                  <div>
                    <dt>Happened during</dt>
                    <dd>{entry.endpoint}</dd>
                  </div>
                )}
              </dl>
            </Disclosure>
          )}
        </>
      );
    case "incident": {
      const { incident } = entry;
      const cause = incident.suspects[0];
      return (
        <>
          <Title>
            Incident: {incident.error_type}
            {incident.status === "resolved" && " (over now)"}
          </Title>
          <p className="mt-0.5 text-sm break-words">
            {cause ? (
              <>
                Most likely caused by <strong className="font-semibold">{cause.title}</strong>
              </>
            ) : (
              "No recent change explains it."
            )}
          </p>
          {project && (
            <Link href={`/p/${project}/incidents/${incident.id}`} className={`mt-3 ${button.secondary}`}>
              See what happened
            </Link>
          )}
        </>
      );
    }
  }
}

const CI_RESULTS: Record<string, string> = {
  success: "passed",
  failure: "failed",
  cancelled: "was cancelled",
  timed_out: "timed out",
};
const DEPLOY_STATES: Record<string, string> = {
  success: "New version went live",
  failure: "Deploy failed",
  error: "Deploy failed",
  created: "Deploy requested",
  queued: "Deploy waiting to start",
  pending: "Deploy waiting to start",
  in_progress: "Deploy in progress",
  inactive: "Version replaced by a newer one",
};

const Title = ({ children }: { children: React.ReactNode }) => (
  <p className="font-medium break-words">{children}</p>
);
const Detail = ({ children }: { children: React.ReactNode }) => (
  <p className="mt-0.5 text-sm break-words text-faded">{children}</p>
);
const OutLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} className="mt-2 inline-block text-sm font-medium text-brand hover:text-brand-dark">
    {children}
  </a>
);
