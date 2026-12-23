"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LoginButton } from "@/components/LoginButton";
import { button } from "@/components/ui/button";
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
        <p role="alert" className="mt-6 max-w-lg rounded-lg bg-alarm-soft px-4 py-3 text-sm">
          {problem}
        </p>
      )}
      <div className="mt-8 flex flex-wrap gap-3">
        {data?.user ? (
          <Link href="/projects" className={button.primary}>
            Open your repositories
          </Link>
        ) : (
          <LoginButton />
        )}
        <Link href="/p/demo/overview" className={button.secondary}>
          See the demo
        </Link>
      </div>
    </>
  );
}
