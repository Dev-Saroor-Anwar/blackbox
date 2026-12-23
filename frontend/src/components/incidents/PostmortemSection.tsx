"use client";

import Link from "next/link";
import { FailedMessage } from "@/components/ServerStates";
import { usePostmortem } from "@/hooks/usePostmortem";
import { useProjectId } from "@/hooks/useProjectId";
import { type Block, parseReport, splitCitations } from "@/lib/report";
import type { Postmortem } from "@/services/api";

export function PostmortemSection({ incidentId }: { incidentId: string }) {
  const { report, write, writing, failed } = usePostmortem(incidentId);

  if (report.data === undefined) {
    return report.isError ? (
      <FailedMessage title="The report couldn’t be loaded" onRetry={() => report.refetch()} />
    ) : (
      <p role="status">Loading the report…</p>
    );
  }
  return (
    <>
      {report.data ? (
        <Report report={report.data} />
      ) : (
        <p className="max-w-xl text-sm leading-relaxed">
          A postmortem explains what happened, what caused it and how to prevent it. Every statement names the
          recorded facts behind it.
        </p>
      )}
      {(!report.data || report.data.can_rewrite) && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            onClick={write}
            disabled={writing}
            className="min-h-11 cursor-pointer bg-ink px-4 text-sm font-bold text-sheet hover:bg-ink/85 disabled:cursor-default disabled:bg-faded"
          >
            {writing ? "Writing the report…" : report.data ? "Write it again" : "Write the report"}
          </button>
          <p role="status" className="text-sm text-faded">
            {writing
              ? "This can take up to a minute."
              : report.data?.while_open
                ? "The incident is over now, so the report can be completed."
                : report.data && "The AI may be available again."}
          </p>
        </div>
      )}
      {failed && (
        <p role="alert" className="mt-3 text-sm font-bold text-alarm-ink">
          The report couldn’t be written because the server didn’t answer. Try again.
        </p>
      )}
    </>
  );
}

function Report({ report }: { report: Postmortem }) {
  const project = useProjectId();
  return (
    <div className="bg-sheet px-4 py-6 sm:px-8 sm:py-8">
      <div className="max-w-2xl">
        {parseReport(report.markdown).map((block, index) => (
          <ReportBlock key={index} block={block} />
        ))}
      </div>
      <h4 id="facts" className="mt-8 border-t border-grid pt-5 text-sm font-bold">
        The facts behind it
      </h4>
      <ol className="mt-2 max-w-2xl space-y-2 text-sm text-faded">
        {report.sources.map((source) => (
          <li key={source.number} id={`fact-${source.number}`} className="flex scroll-mt-6 gap-3 target:bg-grid/50">
            <span className="w-5 shrink-0 text-right font-bold text-ink">{source.number}</span>
            <span className="min-w-0 break-words">
              {source.text}{" "}
              {source.event_id && (
                <Link
                  href={`/p/${project}/timeline#${source.event_id}`}
                  className="whitespace-nowrap text-ink underline decoration-grid decoration-2 underline-offset-4 hover:decoration-ink"
                >
                  Show on the timeline
                </Link>
              )}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-6 max-w-2xl text-sm text-faded">
        {report.written_by === "ai"
          ? `Written by Google Gemini (${report.model}) from these facts. Statements with no source, or with a number that isn’t in the facts, were removed automatically. Check the rest before you share it.`
          : "Filled in from a template, without AI."}
      </p>
    </div>
  );
}

function ReportBlock({ block }: { block: Block }) {
  switch (block.kind) {
    case "title":
      return <h3 className="text-2xl font-bold break-words">{block.text}</h3>;
    case "heading":
      return <h4 className="mt-6 font-bold">{block.text}</h4>;
    case "paragraph":
      return (
        <p className="mt-1.5 leading-relaxed break-words">
          <Cited text={block.text} />
        </p>
      );
    case "list":
      return (
        <ul className="mt-1.5 list-disc space-y-1.5 pl-5 leading-relaxed marker:text-faded">
          {block.items.map((item) => (
            <li key={item} className="break-words">
              <Cited text={item} />
            </li>
          ))}
        </ul>
      );
  }
}

/** Text with its source numbers as small links to the facts below. */
function Cited({ text }: { text: string }) {
  return splitCitations(text).map((part, index) =>
    typeof part === "string" ? (
      part
    ) : (
      <a
        key={index}
        href={`#fact-${part}`}
        aria-label={`Fact ${part}`}
        className="ml-0.5 rounded-sm bg-grid/50 px-1 align-super text-[0.65rem] leading-none font-bold hover:bg-grid"
      >
        {part}
      </a>
    ),
  );
}
