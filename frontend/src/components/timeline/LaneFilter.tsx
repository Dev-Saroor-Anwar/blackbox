import { type Lane, LANES } from "@/lib/timeline";

const NAMES: Record<Lane, string> = { commit: "Commits", ci: "Tests", deploy: "Deploys", error: "Errors" };

/** "Everything", or one kind of event. */
export function LaneFilter({
  shown,
  onChange,
}: {
  shown: Lane | null;
  onChange: (lane: Lane | null) => void;
}) {
  return (
    <div role="group" aria-label="Show" className="mb-4 flex flex-wrap gap-2">
      {[null, ...LANES].map((lane) => (
        <button
          key={lane ?? "all"}
          type="button"
          aria-pressed={shown === lane}
          onClick={() => onChange(lane)}
          className={`min-h-10 cursor-pointer rounded-full border px-4 text-sm font-medium transition-colors ${
            shown === lane ? "border-ink bg-ink text-white" : "border-grid bg-sheet text-faded hover:text-ink"
          }`}
        >
          {lane ? NAMES[lane] : "Everything"}
        </button>
      ))}
    </div>
  );
}
