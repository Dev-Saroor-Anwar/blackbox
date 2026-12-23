import type { Metadata } from "next";
import { Suspense } from "react";
import { WaitingMessage } from "@/components/ServerStates";
import { TimelineView } from "@/components/timeline/TimelineView";

export const metadata: Metadata = { title: "Timeline" };

export default function TimelinePage() {
  return (
    // The view reads its filter from the address, which is only known in the browser.
    <Suspense fallback={<WaitingMessage what="the timeline" />}>
      <TimelineView />
    </Suspense>
  );
}
