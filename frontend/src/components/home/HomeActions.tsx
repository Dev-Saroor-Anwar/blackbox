"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LoginButton } from "@/components/LoginButton";
import { useMe } from "@/hooks/useAccount";

/** Why someone was sent back here from logging in (see the backend's routes/auth.py). */
const PROBLEMS: Record<string, string> = {
  cancelled: "You cancelled logging in. You can try again, or look at the demo.",
  expired: "That login took too long or was started in another window. Try again.",
  failed: "GitHub didn’t complete the login. Try again in a moment.",
  unavailable: "Logging in isn’t set up on this server yet. The demo works without it.",
};

export function HomeActions() {
  const { data } = useMe();
  const problem = PROBLEMS[useSearchParams().get("login") ?? ""];
  return (
    <>
      {problem && !data?.user && (
        <p role="alert" className="mt-6 max-w-xl border-l-4 border-alarm bg-sheet px-4 py-3">
          {problem}
        </p>
      )}
      <div className="mt-8 flex flex-wrap gap-3">
        {data?.user ? (
          <Link
            href="/projects"
            className="inline-flex min-h-12 items-center bg-ink px-5 font-bold text-sheet hover:bg-ink/85"
          >
            Open your repositories
          </Link>
        ) : (
          <LoginButton />
        )}
        <Link
          href="/p/demo/timeline"
          className="inline-flex min-h-12 items-center border-2 border-ink bg-sheet px-5 font-bold hover:bg-paper"
        >
          See the demo
        </Link>
      </div>
    </>
  );
}
