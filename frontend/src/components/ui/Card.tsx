export const Card = ({ className = "", children }: { className?: string; children: React.ReactNode }) => (
  <div className={`rounded-xl border border-grid bg-sheet shadow-card ${className}`}>{children}</div>
);

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight break-words sm:text-3xl">{title}</h1>
      {children && <p className="mt-1.5 max-w-2xl leading-relaxed text-faded">{children}</p>}
    </header>
  );
}
