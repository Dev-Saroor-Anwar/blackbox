import { Check } from "lucide-react";
import Link from "next/link";
import { button } from "@/components/ui/button";
import { Card } from "@/components/ui/Card";
import { useProject } from "@/hooks/useAccount";
import type { TimelineEvent } from "@/services/api";

/** What's left to do for a new repository. Disappears once everything is done. */
export function GettingStarted({ project, events }: { project: string; events: TimelineEvent[] }) {
  const { data } = useProject(project);
  if (!data) return null;
  const steps = [
    { name: "Connect the repository", done: data.connected, help: "Give Blackbox access again on GitHub." },
    {
      name: "Record your first commit",
      done: events.some((event) => event.source === "github"),
      help: "Push any commit. It appears here by itself.",
    },
    {
      name: "Tell Blackbox about errors",
      done: data.has_key && events.some((event) => event.source === "error"),
      help: "Without this, Blackbox can’t notice when your app breaks. It takes about 5 minutes.",
      href: `/p/${project}/setup`,
    },
  ];
  const next = steps.find((step) => !step.done);
  if (!next) return null;
  return (
    <Card className="mt-4 px-5 py-5">
      <h2 className="font-semibold">Finish setting up</h2>
      <p className="mt-0.5 text-sm text-faded">
        {steps.filter((step) => step.done).length} of {steps.length} done
      </p>
      <ol className="mt-4 space-y-4">
        {steps.map((step, index) => (
          <li key={step.name} className="flex gap-3">
            <span
              className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                step.done
                  ? "bg-deploy-soft text-deploy"
                  : step === next
                    ? "bg-brand text-white"
                    : "border border-grid text-faded"
              }`}
            >
              {step.done ? <Check className="size-4" aria-label="Done" /> : index + 1}
            </span>
            <div className="min-w-0">
              <p className={step.done ? "text-faded" : "font-medium"}>{step.name}</p>
              {step === next && (
                <>
                  <p className="mt-0.5 text-sm leading-relaxed text-faded">{step.help}</p>
                  {step.href && (
                    <Link href={step.href} className={`mt-3 ${button.primary}`}>
                      Set it up
                    </Link>
                  )}
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
