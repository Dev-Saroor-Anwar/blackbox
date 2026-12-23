"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LoginButton } from "@/components/LoginButton";
import { FailedMessage, WaitingMessage } from "@/components/ServerStates";
import { button } from "@/components/ui/button";
import { Card } from "@/components/ui/Card";
import { useProject } from "@/hooks/useAccount";
import { useProjectId } from "@/hooks/useProjectId";
import { ApiError } from "@/services/api";

/** Shows a project's pages only to people who may see it. The server enforces the same rule. */
export function ProjectGate({ children }: { children: React.ReactNode }) {
  const id = useProjectId();
  // The demo is open to everyone, so there's nothing to wait for.
  if (id === "demo")
    return (
      <>
        <p className="mb-6 rounded-lg bg-brand-soft px-4 py-3 text-sm">
          You’re looking at the public demo.{" "}
          <Link href="/projects" className="font-medium text-brand hover:text-brand-dark">
            Use it with your own repository
          </Link>
        </p>
        {children}
      </>
    );
  return <PrivateProject id={id}>{children}</PrivateProject>;
}

function PrivateProject({ id, children }: { id: string; children: React.ReactNode }) {
  const { data, error, refetch } = useProject(id);
  const pathname = usePathname();
  if (data)
    return (
      <>
        {!data.connected && (
          <p className="mb-6 rounded-lg bg-alarm-soft px-4 py-3 text-sm">
            Blackbox no longer has access to {data.name} on GitHub, so nothing new is recorded.
          </p>
        )}
        {children}
      </>
    );
  const status = error instanceof ApiError ? error.status : null;
  return (
    <Card className="px-5 py-10 text-center">
      {status === 401 ? (
        <>
          <h1 className="mb-2 text-xl font-semibold">Log in to see this repository</h1>
          <p className="mb-5 text-sm text-faded">Only people who can see it on GitHub can see it here.</p>
          <LoginButton next={pathname} />
        </>
      ) : status === 404 ? (
        <>
          <h1 className="text-xl font-semibold">You can’t see this repository</h1>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-faded">
            It doesn’t exist here, or your GitHub account doesn’t have access. If you were given access
            recently, log out and in again.
          </p>
          <Link href="/projects" className={`mt-5 ${button.secondary}`}>
            Your repositories
          </Link>
        </>
      ) : error ? (
        <FailedMessage title="The repository couldn’t be loaded" onRetry={() => refetch()} />
      ) : (
        <WaitingMessage what="the repository" />
      )}
    </Card>
  );
}
