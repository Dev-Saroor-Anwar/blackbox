import Link from "next/link";
import { Simulated } from "@/components/Simulated";
import { formatClock, formatDuration, formatRate, plural } from "@/lib/time";
import type { Entry } from "@/lib/timeline";
import { RecorderStrip } from "./RecorderStrip";

/** Without a `project` it's an example, so an incident has no page to link to. */
export function TimelineEntry({
  entry,
  project,
  marked = false,
}: {
  entry: Entry;
  project?: string;
  marked?: boolean;
}) {
  return (
    <li id={entry.id} aria-current={marked || undefined} className="flex scroll-mt-24 gap-3 sm:gap-6">
      <time
        dateTime={new Date(entry.time).toISOString()}
        className="hidden w-18 shrink-0 pt-4 text-right text-sm text-faded sm:block"
      >
        {formatClock(entry.time)}
      </time>
      <RecorderStrip entry={entry} />
      <div className={`min-w-0 flex-1 py-3.5 ${marked ? "-mx-3 bg-sheet px-3" : ""}`}>
        <span className="text-xs text-faded sm:hidden">{formatClock(entry.time)}</span>
        <EntryBody entry={entry} project={project} />
      </div>
    </li>
  );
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
          <Detail>
            {entry.author ? `${entry.author} committed ` : "Commit "}
            <Sha sha={entry.sha} url={entry.url} />
          </Detail>
          <Files files={entry.files} />
        </>
      );
    case "ci":
      return (
        <>
          <Title alarm={entry.result === "failure"}>
            {entry.workflow} {CI_RESULTS[entry.result] ?? entry.result.replaceAll("_", " ")}
          </Title>
          <Detail>
            Ran on <Sha sha={entry.sha} url={entry.url} />
          </Detail>
        </>
      );
    case "deploy":
      return (
        <>
          <Title alarm={/fail|error/.test(entry.state)}>
            {DEPLOY_STATES[entry.state] ?? `Deploy ${entry.state.replaceAll("_", " ")}`}
            {entry.simulated && <Simulated />}
          </Title>
          <Detail>
            Version <Sha sha={entry.sha} />
            {entry.environment && ` to ${entry.environment}`}
            {entry.tookMs != null && entry.state === "success" && `, took ${formatDuration(entry.tookMs)}`}
          </Detail>
        </>
      );
    case "error":
      return (
        <>
          <Title alarm>
            {entry.type}
            {entry.count > 1 &&
              `, ${entry.count.toLocaleString("en")} times in ${formatDuration(entry.lastMs - entry.time)}`}
          </Title>
          {entry.message && <Detail>{entry.message}</Detail>}
          {(entry.file || entry.endpoint) && (
            <Detail>
              {entry.file && `Raised in ${entry.file}`}
              {entry.file && entry.endpoint && ", during "}
              {!entry.file && entry.endpoint && "During "}
              {entry.endpoint}
            </Detail>
          )}
        </>
      );
    case "incident": {
      const { incident } = entry;
      const suspect = incident.suspects[0];
      return (
        <div className="bg-alarm px-4 py-3 text-ink">
          <p className="font-bold break-words">
            Incident {incident.status === "open" ? "open" : "resolved"}: {incident.error_type}
          </p>
          <p className="mt-1 text-sm">
            {plural(incident.error_count, "error")}. Normally there are{" "}
            {formatRate(incident.baseline_per_minute)}.
          </p>
          <p className="mt-1 text-sm break-words">
            {suspect ? (
              <>
                Most likely cause: <strong>{suspect.title}</strong> (score {suspect.score} of 100)
              </>
            ) : (
              "No recent change explains it."
            )}
          </p>
          {project && (
            <Link
              href={`/p/${project}/incidents/${incident.id}`}
              className="mt-1 inline-block py-1.5 text-sm font-bold underline decoration-2 underline-offset-4"
            >
              See the evidence
            </Link>
          )}
        </div>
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
  success: "Deployed",
  failure: "Deploy failed",
  error: "Deploy failed",
  created: "Deploy requested",
  queued: "Deploy queued",
  pending: "Deploy waiting",
  in_progress: "Deploying",
  inactive: "Deploy replaced by a newer one",
};

const Title = ({ alarm = false, children }: { alarm?: boolean; children: React.ReactNode }) => (
  <p className={`font-bold break-words ${alarm ? "text-alarm-ink" : ""}`}>{children}</p>
);

const Detail = ({ children }: { children: React.ReactNode }) => (
  <p className="mt-0.5 text-sm break-words text-faded">{children}</p>
);

function Sha({ sha, url }: { sha: string | null; url?: string | null }) {
  const short = sha?.slice(0, 7) ?? "unknown";
  if (!url) return <>{short}</>;
  return (
    <a href={url} className="underline decoration-grid decoration-2 underline-offset-4 hover:decoration-ink">
      {short}
    </a>
  );
}

function Files({ files }: { files: string[] }) {
  if (files.length === 0) return null;
  if (files.length === 1) return <Detail>Changed {files[0]}</Detail>;
  return (
    <details className="mt-0.5 text-sm text-faded">
      <summary className="w-fit cursor-pointer py-0.5 hover:text-ink">{files.length} files changed</summary>
      <ul className="mt-1 border-l-2 border-grid pl-3 text-ink">
        {files.map((file) => (
          <li key={file} className="py-0.5 break-all">
            {file}
          </li>
        ))}
      </ul>
    </details>
  );
}
