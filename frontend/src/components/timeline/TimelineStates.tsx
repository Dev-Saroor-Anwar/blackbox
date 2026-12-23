"use client";

import Link from "next/link";
import { FailedMessage, WaitingMessage } from "@/components/ServerStates";
import { RecorderStrip } from "./RecorderStrip";

/** Blank recorder paper next to a message, so waiting and empty pages still look like the page. */
function BlankStrip({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-72 gap-3 sm:gap-6">
      <span className="hidden w-18 shrink-0 sm:block" />
      <RecorderStrip />
      <div className="max-w-md py-3.5">{children}</div>
    </div>
  );
}

export function TimelineLoading() {
  return (
    <BlankStrip>
      <p role="status">Loading the timeline…</p>
    </BlankStrip>
  );
}

export function TimelineWaiting() {
  return (
    <BlankStrip>
      <WaitingMessage what="the timeline" />
    </BlankStrip>
  );
}

export function TimelineFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <BlankStrip>
      <FailedMessage title="The timeline couldn’t be loaded" onRetry={onRetry} />
    </BlankStrip>
  );
}

export function TimelineEmpty({ project }: { project: string }) {
  return (
    <BlankStrip>
      <p className="font-bold">Nothing recorded yet</p>
      <p className="mt-1 text-sm text-faded">
        Push a commit to the repository, and it appears here within a few seconds.
      </p>
      {project !== "demo" && (
        <Link
          href={`/p/${project}/setup`}
          className="mt-3 inline-block py-2 text-sm underline decoration-grid decoration-2 underline-offset-4 hover:decoration-ink"
        >
          Set up error reporting
        </Link>
      )}
    </BlankStrip>
  );
}

export function TimelineFilteredOut({ onShowAll }: { onShowAll: () => void }) {
  return (
    <BlankStrip>
      <p className="font-bold">Nothing matches these filters</p>
      <button
        type="button"
        onClick={onShowAll}
        className="mt-3 min-h-11 cursor-pointer border-2 border-ink bg-sheet px-4 text-sm"
      >
        Show everything
      </button>
    </BlankStrip>
  );
}
