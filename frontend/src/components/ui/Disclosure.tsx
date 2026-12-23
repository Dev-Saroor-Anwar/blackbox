import { ChevronRight } from "lucide-react";

/** Something people can open if they want to know more. */
export function Disclosure({
  label,
  open,
  children,
}: {
  label: string;
  open?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details open={open} className="group">
      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 rounded text-sm font-medium text-brand hover:text-brand-dark">
        <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden="true" />
        {label}
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}
