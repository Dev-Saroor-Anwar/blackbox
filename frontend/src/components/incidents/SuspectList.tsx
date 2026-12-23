import { Simulated } from "@/components/Simulated";
import { Card } from "@/components/ui/Card";
import { Disclosure } from "@/components/ui/Disclosure";
import { describeScore } from "@/lib/likelihood";
import type { Suspect } from "@/services/api";

/** The likeliest cause in full, and the other changes behind a click. */
export function SuspectList({ suspects }: { suspects: Suspect[] }) {
  const [top, ...others] = suspects;
  if (!top) {
    return (
      <Card className="px-5 py-8 text-center">
        <p className="font-medium">No recent change explains it</p>
        <p className="mx-auto mt-1 max-w-lg text-sm leading-relaxed text-faded">
          Nothing that went live in the 2 hours before looks related. The cause may be outside the code, such
          as a service it depends on.
        </p>
      </Card>
    );
  }
  return (
    <>
      <Card className="px-5 py-5 sm:px-6 sm:py-6">
        <p className="text-sm font-medium text-alarm-ink">Most likely cause</p>
        <h2 className="mt-1 text-xl font-semibold break-words">
          {top.title}
          {top.simulated && <Simulated />}
        </h2>
        <Origin suspect={top} />
        <h3 className="mt-5 text-sm font-medium">Why we think so</h3>
        <Reasons suspect={top} />
        <Score score={top.score} />
      </Card>
      {others.length > 0 && (
        <div className="mt-4">
          <Disclosure
            label={`${others.length} other ${others.length === 1 ? "change" : "changes"} we checked`}
          >
            <ol className="space-y-3">
              {others.map((suspect) => (
                <li key={suspect.event_id}>
                  <Card className="px-5 py-4">
                    <h3 className="font-medium break-words">
                      {suspect.title}
                      {suspect.simulated && <Simulated />}
                    </h3>
                    <Origin suspect={suspect} />
                    <Reasons suspect={suspect} />
                    <Score score={suspect.score} />
                  </Card>
                </li>
              ))}
            </ol>
          </Disclosure>
        </div>
      )}
    </>
  );
}

function Origin({ suspect }: { suspect: Suspect }) {
  const id = suspect.sha?.slice(0, 7);
  return (
    <p className="mt-0.5 text-sm text-faded">
      {suspect.kind === "commit" ? "Commit" : "Deploy"} {id}
      {suspect.author && ` by ${suspect.author}`}
      {suspect.url && /^https?:\/\//.test(suspect.url) && (
        <a href={suspect.url} className="ml-3 font-medium text-brand hover:text-brand-dark">
          Open on GitHub
        </a>
      )}
    </p>
  );
}

const Reasons = ({ suspect }: { suspect: Suspect }) => (
  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed marker:text-faded">
    {suspect.reasons.map((reason) => (
      <li key={reason} className="break-words">
        {reason}
      </li>
    ))}
  </ul>
);

function Score({ score }: { score: number }) {
  return (
    <div className="mt-4 flex items-center gap-3 text-sm">
      <div aria-hidden="true" className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-grid">
        <div className="h-full rounded-full bg-ink" style={{ width: `${score}%` }} />
      </div>
      <p title="How well this change fits the errors. It is not a probability.">
        {describeScore(score)} <span className="text-faded">({score} of 100)</span>
      </p>
    </div>
  );
}
