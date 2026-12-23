"use client";

import { ChevronRight, FolderGit2 } from "lucide-react";
import Link from "next/link";
import { LoginButton } from "@/components/LoginButton";
import { FailedMessage, WaitingMessage } from "@/components/ServerStates";
import { Badge } from "@/components/ui/Badge";
import { button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/Card";
import { useProjects } from "@/hooks/useAccount";
import { formatMoment } from "@/lib/time";
import { ApiError } from "@/services/api";

export function ProjectList() {
  const { data, error, refetch, dataUpdatedAt } = useProjects();
  const loggedOut = error instanceof ApiError && error.status === 401;
  return (
    <div className="mx-auto max-w-3xl pt-6 sm:pt-10">
      <PageHeader title="Your repositories">Pick one to see how it’s doing.</PageHeader>
      <Card className="overflow-hidden">
        {data ? (
          data.projects.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <FolderGit2 className="mx-auto mb-3 size-8 text-brand" aria-hidden="true" />
              <p className="font-medium">Choose your first repository</p>
              <p className="mx-auto mt-1 mb-5 max-w-md text-sm leading-relaxed text-faded">
                GitHub will ask which ones Blackbox may watch. It gets read access only, and you can change
                this at any time.
              </p>
              {data.install_url && (
                <a href={data.install_url} className={button.primary}>
                  Choose repositories
                </a>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-grid">
              {data.projects.map((project) => (
                <li key={project.id} className="relative flex items-center gap-4 px-5 py-4 hover:bg-paper">
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/p/${project.id}/overview`}
                      className="font-medium break-words after:absolute after:inset-0"
                    >
                      {project.name}
                    </Link>
                    <p className="mt-0.5 text-sm text-faded">
                      {project.connected
                        ? project.last_event_at
                          ? `Last activity ${formatMoment(Date.parse(project.last_event_at), dataUpdatedAt).replace(/^(Today|Yesterday)/, (day) => day.toLowerCase())}`
                          : "Connected. Nothing recorded yet."
                        : "Disconnected on GitHub. Its history is still here."}
                    </p>
                  </div>
                  {project.connected && !project.has_key && <Badge look="neutral">Setup not finished</Badge>}
                  <ChevronRight className="size-5 shrink-0 text-faded" aria-hidden="true" />
                </li>
              ))}
            </ul>
          )
        ) : loggedOut ? (
          <div className="px-5 py-10 text-center">
            <p className="mb-5">Log in to connect a repository, or to see the ones you connected.</p>
            <LoginButton />
          </div>
        ) : error ? (
          <FailedMessage title="Your repositories couldn’t be loaded" onRetry={() => refetch()} />
        ) : (
          <WaitingMessage what="your repositories" />
        )}
      </Card>
      {data?.install_url && data.projects.length > 0 && (
        <a href={data.install_url} className={`mt-4 ${button.secondary}`}>
          Add or remove repositories
        </a>
      )}
    </div>
  );
}
