import { type Entry, LANES } from "@/lib/timeline";
import { LaneMark } from "./LaneMark";

/** Where each lane's line sits, as a percentage of the strip's width. */
const LANE_X = { commit: 12, ci: 30, deploy: 48, error: 76 } as const;
const LINE = { commit: "stroke-commit/45", ci: "stroke-ci/45", deploy: "stroke-deploy/45" } as const;

/**
 * One row's piece of the recorder paper. Rows sit directly under each other, so the lines
 * join up. The error pen runs straight when calm and swings wider the more errors there are.
 */
export function RecorderStrip({ entry }: { entry?: Entry }) {
  const burst = entry?.kind === "error" ? entry.count : 0;
  const failed =
    (entry?.kind === "deploy" && /fail|error/.test(entry.state)) ||
    (entry?.kind === "ci" && entry.result !== "success");
  return (
    <div
      aria-hidden="true"
      className="relative w-16 shrink-0 self-stretch border-x border-grid bg-sheet bg-[repeating-linear-gradient(to_bottom,transparent_0_11px,var(--color-grid)_11px_12px)] bg-[length:100%_12px] sm:w-28"
    >
      <span className="absolute inset-0 bg-sheet/60" />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
        {LANES.filter((lane) => lane !== "error").map((lane) => (
          <path
            key={lane}
            d={`M${LANE_X[lane]} 0V100`}
            className={LINE[lane]}
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <path
          d={penPath(burst)}
          fill="none"
          className={burst > 0 ? "pen-burst stroke-alarm" : "stroke-alarm/60"}
          strokeWidth={burst > 0 ? 2 : 1.5}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {entry && entry.kind !== "error" && entry.kind !== "incident" && (
        <span
          className="absolute top-5 -translate-x-1/2 rounded-full bg-sheet p-0.5"
          style={{ left: `${LANE_X[entry.lane]}%` }}
        >
          <LaneMark lane={entry.lane} failed={failed} />
        </span>
      )}
      {entry?.kind === "incident" && (
        <span className="absolute inset-y-2 right-0 w-1.5 bg-alarm" />
      )}
    </div>
  );
}

/** Straight for 0 errors; otherwise a trace whose swing grows with the count, up to a limit. */
function penPath(errors: number) {
  const x = LANE_X.error;
  if (errors === 0) return `M${x} 0V100`;
  const swing = Math.min(5 + Math.log2(errors) * 3.5, 21);
  // Uneven on purpose, like a real trace. Fixed numbers, so it never changes between renders.
  const shape = [0.3, -0.5, 0.9, -1, 0.7, -0.85, 1, -0.6, 0.45, -0.25];
  const points = shape.map((amount, i) => `L${x + amount * swing} ${14 + i * 8}`);
  return `M${x} 0V8${points.join("")}L${x} 94V100`;
}
