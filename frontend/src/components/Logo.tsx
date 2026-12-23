import Link from "next/link";

export const Logo = () => (
  <Link href="/" className="flex items-center gap-2.5 rounded text-base font-semibold">
    <svg viewBox="0 0 28 20" className="h-5 w-7" aria-hidden="true">
      <rect width="28" height="20" rx="5" fill="#f2641a" />
      <path d="M8.5 0v20M19.5 0v20" stroke="#fff" strokeWidth="3" />
    </svg>
    Blackbox
  </Link>
);
