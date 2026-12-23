import { GitBranch, Radar, SearchCheck } from "lucide-react";
import { Suspense } from "react";
import { TimelineEntry } from "@/components/timeline/TimelineEntry";
import { Card } from "@/components/ui/Card";
import { EXAMPLE_ENTRIES } from "./example";
import { HomeActions } from "./HomeActions";

const STEPS = [
  {
    Icon: GitBranch,
    title: "Connect a repository",
    text: "Log in with GitHub and choose which ones to watch.",
  },
  { Icon: Radar, title: "Blackbox keeps watch", text: "It records every commit, deploy and error for you." },
  {
    Icon: SearchCheck,
    title: "See what broke it",
    text: "When errors jump, it shows the change that most likely did it.",
  },
];

export function Home() {
  return (
    <>
      <section className="grid items-center gap-10 pt-10 pb-16 sm:pt-16 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
        <div>
          <h1 className="text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">
            Find out what broke your app
          </h1>
          <p className="mt-4 max-w-lg text-lg leading-relaxed text-faded">
            When your app starts failing, Blackbox shows which code change most likely caused it, and why.
          </p>
          {/* The buttons depend on who is logged in and on the address. */}
          <Suspense fallback={<div className="mt-8 h-11" />}>
            <HomeActions />
          </Suspense>
        </div>
        <figure>
          <Card className="overflow-hidden">
            <ol className="divide-y divide-grid">
              {EXAMPLE_ENTRIES.map((entry) => (
                <TimelineEntry key={entry.id} entry={entry} />
              ))}
            </ol>
          </Card>
          <figcaption className="mt-3 text-center text-sm text-faded">
            Example: a small change broke the checkout
          </figcaption>
        </figure>
      </section>

      <section aria-labelledby="how" className="border-t border-grid pt-12">
        <h2 id="how" className="text-2xl font-semibold tracking-tight">
          How it works
        </h2>
        <ol className="mt-6 grid gap-8 sm:grid-cols-3">
          {STEPS.map(({ Icon, title, text }) => (
            <li key={title}>
              <Icon className="size-6 text-brand" aria-hidden="true" />
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-faded">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-14 border-t border-grid pt-12">
        <h2 className="text-2xl font-semibold tracking-tight">What it can see</h2>
        <p className="mt-3 max-w-2xl leading-relaxed text-faded">
          Only the repositories you choose, and it can’t change anything in them. It records commit titles,
          the names of changed files, test results and deploys. It doesn’t read or store your code.
        </p>
      </section>
    </>
  );
}
