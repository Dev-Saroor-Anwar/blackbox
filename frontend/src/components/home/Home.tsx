import Link from "next/link";
import { Suspense } from "react";
import { TimelineEntry } from "@/components/timeline/TimelineEntry";
import { HomeActions } from "./HomeActions";
import { EXAMPLE_ENTRIES } from "./example";

export function Home() {
  return (
    <>
      <section className="pt-10 pb-12 sm:pt-16">
        <h1 className="max-w-3xl text-4xl leading-[1.1] font-bold tracking-tight text-balance sm:text-6xl">
          Something broke. See which change did it.
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed">
          Blackbox is a flight recorder for software. It records every commit, deploy and error, and when errors jump
          it names the change that most likely caused them.
        </p>
        {/* The buttons depend on who is logged in and on the address. */}
        <Suspense fallback={<div className="mt-8 h-12" />}>
          <HomeActions />
        </Suspense>
      </section>

      <section aria-labelledby="example">
        <h2 id="example" className="mb-4 text-xl font-bold">
          An outage, as Blackbox records it
        </h2>
        <ol>
          {EXAMPLE_ENTRIES.map((entry) => (
            <TimelineEntry key={entry.id} entry={entry} />
          ))}
        </ol>
        <p className="mt-4 text-sm text-faded">
          An example. The{" "}
          <Link href="/p/demo/timeline" className="underline underline-offset-4">
            demo
          </Link>{" "}
          has real recordings.
        </p>
      </section>

      <section className="mt-16 max-w-2xl">
        <h2 className="text-xl font-bold">What it can see</h2>
        <p className="mt-2 leading-relaxed">
          Only the repositories you choose, and it can’t change anything in them. It records commit titles, the names
          of changed files, test results and deploys. It doesn’t read or store your code.
        </p>
      </section>
    </>
  );
}
