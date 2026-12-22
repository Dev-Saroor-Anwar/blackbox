import Link from "next/link";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-4xl px-4 pb-24 sm:px-8">
      <header className="flex items-center justify-between py-5">
        <Link href="/timeline" className="flex items-center gap-2.5 rounded-sm text-lg font-bold">
          <svg viewBox="0 0 28 18" className="h-[18px] w-7" aria-hidden="true">
            <rect width="28" height="18" rx="4" className="fill-alarm" />
            <path d="M8 0v18M20 0v18" className="stroke-sheet" strokeWidth="3" />
          </svg>
          Blackbox
        </Link>
        <a
          href="https://github.com/Dev-Saroor-Anwar/blackbox"
          className="rounded-sm py-2 text-sm underline decoration-grid decoration-2 underline-offset-4 hover:decoration-ink"
        >
          Source on GitHub
        </a>
      </header>
      <main>{children}</main>
    </div>
  );
}
