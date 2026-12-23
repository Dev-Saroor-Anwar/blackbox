"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGES = [
  { href: "/timeline", name: "Timeline" },
  { href: "/incidents", name: "Incidents" },
];

export function MainNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex gap-5">
      {PAGES.map(({ href, name }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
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
