"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLogOut, useMe } from "@/hooks/useAccount";
import { loginHref } from "@/services/account";

const LINK = "rounded-sm py-2 underline decoration-grid decoration-2 underline-offset-4 hover:decoration-ink";

export function UserMenu() {
  const { data } = useMe();
  const logOut = useLogOut();
  const pathname = usePathname();
  if (!data) return null;
  return (
    <div className="order-2 ml-auto flex items-center gap-4 text-sm sm:order-3">
      {data.user ? (
        <>
          <Link href="/projects" className={LINK}>
            Your repositories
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
