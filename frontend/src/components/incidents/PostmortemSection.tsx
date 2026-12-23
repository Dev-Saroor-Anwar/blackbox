"use client";

import { ChevronRight, FileText } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { FailedMessage, WaitingMessage } from "@/components/ServerStates";
import { button } from "@/components/ui/button";
import { Card } from "@/components/ui/Card";
import { usePostmortem } from "@/hooks/usePostmortem";
import { useProjectId } from "@/hooks/useProjectId";
import { type Block, parseReport, splitCitations } from "@/lib/report";
import type { Postmortem } from "@/services/api";

export function PostmortemSection({ incidentId }: { incidentId: string }) {
  const { report, write, writing, failed } = usePostmortem(incidentId);

  if (report.data === undefined) {
    return (
      <Card>
        {report.isError ? (
          <FailedMessage title="The report couldn’t be loaded" onRetry={() => report.refetch()} />
        ) : (
          <WaitingMessage what="the report" />
        )}
      </Card>
    );
  }
  const action = (
    <>
      <button type="button" onClick={write} disabled={writing} className={button.primary}>
        {writing ? "Writing the report…" : report.data ? "Write it again" : "Write the report"}
      </button>
      <p role="status" className="mt-2 text-sm text-faded empty:hidden">
        {writing
          ? "This can take up to a minute."
          : report.data?.while_open
            ? "The incident is over now, so the report can be completed."
            : report.data && "The AI may be available again."}
      </p>
      {failed && (
        <p role="alert" className="mt-3 text-sm font-medium text-alarm-ink">
          The report couldn’t be written because the server didn’t answer. Try again.
        </p>
      )}
    </>
  );
  if (!report.data)
    return (
      <Card className="px-5 py-10 text-center">
        <FileText className="mx-auto mb-3 size-8 text-brand" aria-hidden="true" />
        <p className="font-medium">Get a report you can share</p>
        <p className="mx-auto mt-1 mb-5 max-w-md text-sm leading-relaxed text-faded">
          It explains what happened, what caused it and how to prevent it, using only what Blackbox recorded.
        </p>
        {action}
      </Card>
    );
  return (
    <>
      <Report report={report.data} />
      {report.data.can_rewrite && <div className="mt-4">{action}</div>}
    </>
  );
}

function Report({ report }: { report: Postmortem }) {
  const project = useProjectId();
  // The facts are closed at first. Clicking a number in the text opens them and jumps there.
  const [open, setOpen] = useState(false);
  const facts = useRef<HTMLOListElement>(null);
  function showFact(number: number) {
    flushSync(() => setOpen(true));
    const fact = facts.current?.children[number - 1] as HTMLElement | undefined;
    fact?.scrollIntoView({ block: "center" });
    fact?.focus();
  }
  return (
    <Card className="px-5 py-6 sm:px-8 sm:py-8">
      {parseReport(report.markdown).map((block, index) => (
        <ReportBlock key={index} block={block} onFact={showFact} />
      ))}
      <div className="mt-8 border-t border-grid pt-4">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="inline-flex min-h-8 cursor-pointer items-center gap-1 text-sm font-medium text-brand hover:text-brand-dark"
        >
          <ChevronRight
            className={`size-4 transition-transform ${open ? "rotate-90" : ""}`}
            aria-hidden="true"
          />
          The {report.sources.length} facts behind this report
        </button>
        {open && (
          <ol ref={facts} className="mt-3 space-y-1 text-sm">
            {report.sources.map((source) => (
              <li key={source.number} tabIndex={-1} className="flex gap-3 rounded-lg p-2 focus:bg-brand-soft">
                <span className="w-5 shrink-0 text-right font-semibold">{source.number}</span>
                <span className="min-w-0 break-words">
                  {source.text}{" "}
                  {source.event_id && (
                    <Link
                      href={`/p/${project}/timeline#${source.event_id}`}
                      className="font-medium whitespace-nowrap text-brand hover:text-brand-dark"
                    >
                      Show on the timeline
                    </Link>
                  )}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <p className="mt-4 text-sm leading-relaxed text-faded">
        {report.written_by === "ai"
          ? `Written by Google Gemini (${report.model}). Statements with no source, or with a number that isn’t in the facts, were removed. Check the rest before you share it.`
          : "Filled in from a template, without AI."}
      </p>
    </Card>
  );
}

type OnFact = (number: number) => void;

function ReportBlock({ block, onFact }: { block: Block; onFact: OnFact }) {
  switch (block.kind) {
    case "title":
      return <h2 className="text-xl font-semibold break-words">{block.text}</h2>;
    case "heading":
      return <h3 className="mt-6 font-semibold">{block.text}</h3>;
    case "paragraph":
      return (
        <p className="mt-1.5 leading-relaxed break-words">
          <Cited text={block.text} onFact={onFact} />
        </p>
      );
    case "list":
      return (
        <ul className="mt-1.5 list-disc space-y-1.5 pl-5 leading-relaxed marker:text-faded">
          {block.items.map((item) => (
            <li key={item} className="break-words">
              <Cited text={item} onFact={onFact} />
            </li>
          ))}
        </ul>
      );
  }
}

/** Text with its source numbers as small buttons that show the fact. */
function Cited({ text, onFact }: { text: string; onFact: OnFact }) {
  return splitCitations(text).map((part, index) =>
    typeof part === "string" ? (
      part
    ) : (
      <button
        key={index}
        type="button"
        onClick={() => onFact(part)}
        aria-label={`Fact ${part}`}
        className="ml-1 cursor-pointer rounded bg-brand-soft px-1.5 align-super text-[0.65rem] leading-4 font-semibold text-brand hover:bg-brand hover:text-white"
      >
        {part}
      </button>
    ),
  );
}
