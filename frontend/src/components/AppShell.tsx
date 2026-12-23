import { Suspense } from "react";
import { Logo } from "./Logo";
import { UserMenu } from "./UserMenu";

/** Pages outside a project: the first page and the list of repositories. */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-5xl px-4 pb-24 sm:px-8">
      <header className="flex min-h-16 items-center justify-between gap-4">
        <Logo />
        <Suspense>
          <UserMenu />
        </Suspense>
      </header>
      <main>{children}</main>
    </div>
  );
}
