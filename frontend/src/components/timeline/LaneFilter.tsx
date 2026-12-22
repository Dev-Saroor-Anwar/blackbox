import { type Lane, LANES } from "@/lib/timeline";
import { LaneMark } from "./LaneMark";

const NAMES: Record<Lane, string> = { commit: "Commits", ci: "Tests", deploy: "Deploys", error: "Errors" };

/** Doubles as the legend for the strip: same marks, same order as the lanes. */
export function LaneFilter({ hidden, onToggle }: { hidden: Set<Lane>; onToggle: (lane: Lane) => void }) {
  return (
    <div role="group" aria-label="Show on the timeline" className="flex flex-wrap gap-2">
      {LANES.map((lane) => {
        const shown = !hidden.has(lane);
        return (
          <button
            key={lane}
            type="button"
            aria-pressed={shown}
            onClick={() => onToggle(lane)}
            className={`flex min-h-11 cursor-pointer items-center gap-2 border-2 px-3 text-sm sm:min-h-9 ${
              shown ? "border-ink bg-sheet" : "border-grid text-faded line-through"
            }`}
          >
            <LaneMark lane={lane} />
            {NAMES[lane]}
          </button>
        );
      })}
    </div>
  );
}
