"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLogOut, useMe } from "@/hooks/useAccount";
import { loginHref } from "@/services/account";

const LINK =
  "flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-faded hover:bg-paper hover:text-ink";

export function UserMenu({ stacked = false }: { stacked?: boolean }) {
  const { data } = useMe();
  const logOut = useLogOut();
  const pathname = usePathname();
  if (!data) return null;
  return (
    <div className={`flex items-center ${stacked ? "lg:flex-col lg:items-stretch" : ""}`}>
      {data.user ? (
        <>
          <Link href="/projects" className={LINK}>
            {/* Shorter on phones, so it fits on one line. */}
            <span className="sm:hidden">Repositories</span>
            <span className="hidden sm:inline">Your repositories</span>
          </Link>
          <button
            type="button"
            onClick={() => logOut.mutate()}
            disabled={logOut.isPending}
            title={`Logged in as ${data.user.login}`}
            className={`cursor-pointer ${LINK}`}
          >
            Log out
          </button>
        </>
      ) : (
        // The first page has its own, bigger button.
        data.login_enabled &&
        pathname !== "/" && (
          <a href={loginHref(pathname.startsWith("/p/demo") ? undefined : pathname)} className={LINK}>
            Log in
          </a>
        )
      )}
    </div>
  );
}
