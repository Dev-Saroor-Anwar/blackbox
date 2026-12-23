"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LoginButton } from "@/components/LoginButton";
import { FailedMessage, WaitingMessage } from "@/components/ServerStates";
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
        <p className="border-l-4 border-ink bg-sheet px-4 py-2.5 text-sm">
          This is the public demo.{" "}
          <Link href="/" className="underline underline-offset-4">
            Connect your own repository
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
        <p className="text-sm break-words text-faded">
          {data.name}
          {data.private && ", private"}
          {!data.connected && ". Blackbox no longer has access on GitHub, so nothing new is recorded."}
        </p>
        {children}
      </>
    );
  const status = error instanceof ApiError ? error.status : null;
  return (
    <div className="pt-10">
      {status === 401 ? (
        <>
          <h1 className="mb-2 text-2xl font-bold">Log in to see this repository</h1>
          <p className="mb-5 text-sm text-faded">Only people who can see it on GitHub can see it here.</p>
          <LoginButton next={pathname} />
        </>
      ) : status === 404 ? (
        <>
          <h1 className="text-2xl font-bold">You can’t see this repository</h1>
          <p className="mt-2 max-w-lg text-sm text-faded">
            It doesn’t exist here, or your GitHub account doesn’t have access. If you were given access recently,
            log out and in again.
          </p>
          <Link href="/projects" className="mt-3 inline-block py-2 underline underline-offset-4">
            Your repositories
          </Link>
        </>
      ) : error ? (
        <FailedMessage title="The repository couldn’t be loaded" onRetry={() => refetch()} />
      ) : (
        <WaitingMessage what="the repository" />
      )}
    </div>
  );
}
