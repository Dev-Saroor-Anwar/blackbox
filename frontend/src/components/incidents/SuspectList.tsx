import { Simulated } from "@/components/Simulated";
import type { Suspect } from "@/services/api";

export function SuspectList({ suspects }: { suspects: Suspect[] }) {
  if (suspects.length === 0) {
    return (
      <>
        <p className="font-bold">No recent change explains it</p>
        <p className="mt-1 max-w-lg text-sm text-faded">
          Nothing that went live in the 2 hours before looks related. The cause may be outside the code, such as a
          service it depends on.
        </p>
      </>
    );
  }
  return (
    <>
      <ol>
        {suspects.map((suspect, index) => (
          <SuspectRow key={suspect.event_id} suspect={suspect} top={index === 0} />
        ))}
      </ol>
      <p className="mt-4 max-w-xl text-sm text-faded">
        The score, out of 100, ranks the changes by how well they fit the errors. It is not a probability.
      </p>
    </>
  );
}

function SuspectRow({ suspect, top }: { suspect: Suspect; top: boolean }) {
  return (
    <li className={`flex gap-4 py-5 sm:gap-7 ${top ? "bg-sheet px-4 sm:px-6" : "border-b border-grid px-4 sm:px-6"}`}>
      <div className="w-14 shrink-0 sm:w-20">
        <p className={`leading-none font-bold ${top ? "text-4xl sm:text-5xl" : "text-2xl text-faded"}`}>
          <span className="sr-only">Score </span>
          {suspect.score}
        </p>
        <div aria-hidden="true" className="mt-2 h-1.5 bg-grid/60">
          <div className={`h-full ${top ? "bg-alarm" : "bg-faded"}`} style={{ width: `${suspect.score}%` }} />
        </div>
      </div>
      <div className="min-w-0">
        {top && <p className="text-sm text-alarm-ink">Most likely cause</p>}
        <h3 className={`font-bold break-words ${top ? "text-xl" : ""}`}>
          {suspect.title}
          {suspect.simulated && <Simulated />}
        </h3>
        <p className="mt-0.5 text-sm text-faded">
          {suspect.author ? `${suspect.author}, ${suspect.kind} ` : suspect.kind === "commit" ? "Commit " : "Deploy "}
          {suspect.url && /^https?:\/\//.test(suspect.url) ? (
            <a
              href={suspect.url}
              className="underline decoration-grid decoration-2 underline-offset-4 hover:decoration-ink"
            >
              {suspect.sha?.slice(0, 7) ?? "details"}
            </a>
          ) : (
            suspect.sha?.slice(0, 7)
          )}
        </p>
        <ul className="mt-2 list-disc space-y-0.5 pl-4 text-sm marker:text-faded">
          {suspect.reasons.map((reason) => (
            <li key={reason} className="break-words">
              {reason}
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}
