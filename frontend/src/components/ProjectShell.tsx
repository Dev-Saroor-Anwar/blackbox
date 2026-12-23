import { Suspense } from "react";
import { Logo } from "./Logo";
import { MainNav } from "./MainNav";
import { ProjectName } from "./projects/ProjectName";
import { UserMenu } from "./UserMenu";

/** A project's pages: a sidebar on wide screens, a bar at the bottom on phones. */
export function ProjectShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="lg:flex">
      <aside className="flex items-center justify-between gap-4 border-b border-grid bg-sheet px-4 py-3 lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col lg:items-stretch lg:justify-start lg:border-r lg:border-b-0 lg:px-4 lg:py-5">
        <Logo />
        {/* These depend on the address and on who is logged in. */}
        <Suspense>
          <ProjectName />
          <MainNav />
          <div className="lg:mt-auto lg:border-t lg:border-grid lg:pt-3">
            <UserMenu stacked />
          </div>
        </Suspense>
      </aside>
      <main className="mx-auto w-full max-w-3xl px-4 pt-6 pb-28 sm:px-8 lg:pt-10 lg:pb-16">{children}</main>
    </div>
  );
}
