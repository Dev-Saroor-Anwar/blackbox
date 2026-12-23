"use client";

import { Activity, House, Settings, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useIncidents } from "@/hooks/useIncidents";
import { useProjectId } from "@/hooks/useProjectId";

const PAGES = [
  { path: "overview", name: "Overview", Icon: House },
  { path: "timeline", name: "Timeline", Icon: Activity },
  { path: "incidents", name: "Incidents", Icon: TriangleAlert },
  { path: "setup", name: "Setup", Icon: Settings },
];

export function MainNav() {
  const project = useProjectId();
  const pathname = usePathname();
  const { data } = useIncidents(project);
  const open = data?.incidents.filter((incident) => incident.status === "open").length ?? 0;
  return (
    <nav
      aria-label="Project"
      className="fixed inset-x-0 bottom-0 z-10 flex border-t border-grid bg-sheet pb-[env(safe-area-inset-bottom)] lg:static lg:mt-2 lg:flex-col lg:gap-1 lg:border-0 lg:pb-0"
    >
      {/* The demo has nothing to set up. */}
      {PAGES.filter(({ path }) => path !== "setup" || project !== "demo").map(({ path, name, Icon }) => {
        const href = `/p/${project}/${path}`;
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={path}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium lg:min-h-10 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:rounded-lg lg:px-3 lg:text-sm ${
              active ? "text-brand lg:bg-brand-soft" : "text-faded hover:text-ink lg:hover:bg-paper"
            }`}
          >
            <Icon className="size-5 lg:size-[18px]" aria-hidden="true" />
            {name}
            {path === "incidents" && open > 0 && (
              <span className="absolute top-1.5 left-[calc(50%+6px)] min-w-5 rounded-full bg-alarm-ink px-1.5 text-center text-xs leading-5 text-white lg:static lg:ml-auto">
                {open}
                <span className="sr-only"> open</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
