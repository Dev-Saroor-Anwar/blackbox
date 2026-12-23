"use client";

import Link from "next/link";
import { LoginButton } from "@/components/LoginButton";
import { FailedMessage, WaitingMessage } from "@/components/ServerStates";
import { useProjects } from "@/hooks/useAccount";
import { formatMoment } from "@/lib/time";
import { ApiError } from "@/services/api";

export function ProjectList() {
  const { data, error, refetch, dataUpdatedAt } = useProjects();
  const loggedOut = error instanceof ApiError && error.status === 401;
  return (
    <>
      <div className="pt-6 pb-8 sm:pt-10">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Your repositories</h1>
      </div>
      {data ? (
        <>
          {data.projects.length === 0 ? (
            <div className="max-w-lg">
              <p className="font-bold">No repositories connected yet</p>
              <p className="mt-1 mb-5 leading-relaxed">
                Choose which ones Blackbox may watch. It asks for read access only, and you can change this on GitHub
                at any time.
              </p>
            </div>
          ) : (
            <ul className="mb-6 border-t border-grid">
              {data.projects.map((project) => (
                <li key={project.id} className="relative border-b border-grid py-4 hover:bg-sheet">
                  <Link
                    href={`/p/${project.id}/timeline`}
                    className="font-bold break-words after:absolute after:inset-0"
                  >
                    {project.name}
                  </Link>
                  <p className="mt-0.5 text-sm text-faded">
                    {project.connected
                      ? project.last_event_at
                        ? `Last event ${formatMoment(Date.parse(project.last_event_at), dataUpdatedAt).replace(/^(Today|Yesterday)/, (day) => day.toLowerCase())}`
                        : "Connected. Nothing recorded yet."
                      : "Disconnected on GitHub. Its history is still here."}
                    {project.connected && !project.has_key && " Error reporting isn’t set up."}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {data.install_url && (
            <a
              href={data.install_url}
              className={`inline-flex min-h-11 items-center px-4 text-sm font-bold ${data.projects.length === 0 ? "bg-ink text-sheet hover:bg-ink/85" : "border-2 border-ink bg-sheet"}`}
            >
              {data.projects.length === 0 ? "Choose repositories" : "Add or remove repositories"}
            </a>
          )}
        </>
      ) : loggedOut ? (
        <>
          <p className="mb-5">Log in to see the repositories you connected.</p>
          <LoginButton />
        </>
      ) : error ? (
        <FailedMessage title="Your repositories couldn’t be loaded" onRetry={() => refetch()} />
      ) : (
        <WaitingMessage what="your repositories" />
      )}
    </>
  );
}
