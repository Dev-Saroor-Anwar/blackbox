import type { Metadata } from "next";
import { Suspense } from "react";
import { TimelineLoading } from "@/components/timeline/TimelineStates";
import { TimelineView } from "@/components/timeline/TimelineView";

export const metadata: Metadata = { title: "Timeline" };

export default function TimelinePage() {
  return (
    // The view reads its filters from the address, which is only known in the browser.
    <Suspense fallback={<TimelineLoading />}>
      <TimelineView />
    </Suspense>
  );
}
