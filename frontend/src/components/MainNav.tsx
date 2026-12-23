"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useProjectId } from "@/hooks/useProjectId";

const PAGES = [
  { path: "timeline", name: "Timeline" },
  { path: "incidents", name: "Incidents" },
  { path: "setup", name: "Setup" },
];

/** The pages of one project. Nothing outside a project. */
export function MainNav() {
  const project = useProjectId();
  const pathname = usePathname();
  if (!project) return null;
  return (
    <nav aria-label="Project" className="order-3 flex w-full gap-5 sm:order-2 sm:w-auto">
      {PAGES.filter(({ path }) => path !== "setup" || project !== "demo").map(({ path, name }) => {
        const href = `/p/${project}/${path}`;
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={path}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`border-b-2 py-2 text-sm ${active ? "border-ink font-bold" : "border-transparent hover:border-grid"}`}
          >
            {name}
          </Link>
        );
      })}
    </nav>
  );
}
