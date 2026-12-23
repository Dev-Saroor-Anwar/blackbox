"use client";

import { button } from "@/components/ui/button";
import { useSlow } from "@/hooks/useSlow";

/** "Loading…", and after a few seconds an explanation of why it's taking long. */
export function WaitingMessage({ what }: { what: string }) {
  const slow = useSlow(true, 4000);
  if (!slow)
    return (
      <p role="status" className="py-10 text-center text-faded">
        Loading {what}…
      </p>
    );
  return (
    <div role="status" className="mx-auto max-w-sm py-10 text-center">
      <p className="font-medium">Waking up the server</p>
      <p className="mt-1 text-sm leading-relaxed text-faded">
        It sleeps when nobody is using it, and takes up to a minute to start. This page fills in by itself.
      </p>
    </div>
  );
}

export function FailedMessage({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <div className="mx-auto max-w-sm py-10 text-center">
      <div role="alert">
        <p className="font-medium">{title}</p>
        <p className="mt-1 text-sm text-faded">The Blackbox server isn’t answering. It may be restarting.</p>
      </div>
      <button type="button" onClick={onRetry} className={`mt-4 ${button.primary}`}>
        Try again
      </button>
    </div>
  );
}
