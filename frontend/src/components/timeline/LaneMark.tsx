import type { Lane } from "@/lib/timeline";

/** Each lane has its own shape as well as its own colour, so colour is never the only clue. */
export function LaneMark({ lane, failed = false }: { lane: Lane; failed?: boolean }) {
  const colour = failed ? "fill-alarm" : FILL[lane];
  return (
    <svg viewBox="0 0 12 12" className={`size-3 shrink-0 ${colour}`} aria-hidden="true">
      {lane === "commit" && <circle cx="6" cy="6" r="5" />}
      {lane === "ci" && <rect x="1.5" y="1.5" width="9" height="9" />}
      {lane === "deploy" && <path d="M6 .8 11.5 11H.5z" />}
      {lane === "error" && (
        <path d="M0 6h3l1.5-5 3 10L9 6h3" fill="none" strokeWidth="2" className="stroke-alarm" />
      )}
    </svg>
  );
}

const FILL: Record<Lane, string> = {
  commit: "fill-commit",
  ci: "fill-ci",
  deploy: "fill-deploy",
  error: "fill-alarm",
};
