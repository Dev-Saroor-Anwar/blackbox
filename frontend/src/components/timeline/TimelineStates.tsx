"use client";

import { useSlow } from "@/hooks/useSlow";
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
  const slow = useSlow(true, 4000);
  if (!slow) return <TimelineLoading />;
  return (
    <BlankStrip>
      <div role="status">
        <p className="font-bold">Waking up the server</p>
        <p className="mt-1 text-sm text-faded">
          It sleeps when nobody is using it, and takes up to a minute to start. The timeline appears by itself.
        </p>
      </div>
    </BlankStrip>
  );
}

export function TimelineFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <BlankStrip>
      <div role="alert">
        <p className="font-bold">The timeline couldn’t be loaded</p>
        <p className="mt-1 text-sm text-faded">The Blackbox server isn’t answering. It may be restarting.</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 min-h-11 cursor-pointer bg-ink px-4 text-sm font-bold text-sheet hover:bg-ink/85"
      >
        Try again
      </button>
    </BlankStrip>
  );
}

export function TimelineEmpty() {
  return (
    <BlankStrip>
      <p className="font-bold">Nothing recorded yet</p>
      <p className="mt-1 text-sm text-faded">
        Push a commit to a connected repository, and it appears here within a few seconds.
      </p>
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
