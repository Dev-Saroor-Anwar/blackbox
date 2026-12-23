"use client";

import { Rocket } from "lucide-react";
import { useState } from "react";
import { Disclosure } from "@/components/ui/Disclosure";
import { type Bar, layoutChart } from "@/lib/chart";
import { formatClock, plural } from "@/lib/time";
import type { Incident, IncidentErrors } from "@/services/api";

const hoursMinutes = (ms: number) => formatClock(ms).slice(0, 5);
const percent = (fraction: number) => `${fraction * 100}%`;

export function ErrorChart({ data, incident }: { data: IncidentErrors; incident: Incident }) {
  const { bars, from, to, top, limit, marker } = layoutChart(data, incident);
  const [picked, setPicked] = useState<number | null>(null);
  const busiest = bars.reduce((best, bar) => (bar.errors > best.errors ? bar : best));
  const shown = (picked != null && bars[picked]) || busiest;

  function pick(event: React.PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * bars.length);
    setPicked(Math.min(Math.max(index, 0), bars.length - 1));
  }

  return (
    <figure>
      <p className="text-sm">
        <strong>{plural(shown.errors, "error")}</strong> {span(shown)}
        {picked == null && ", the busiest moment"}
      </p>

      {/* The marker's label sits above the chart, on the side of its line with more room. */}
      <div className="mr-1 ml-9 h-12 sm:ml-10">
        {marker && (
          <div className="relative h-full">
            <p
              className={`absolute bottom-1.5 flex max-w-[70%] items-center gap-1.5 text-sm ${marker.x > 0.5 ? "flex-row-reverse text-right" : ""}`}
              style={
                marker.x > 0.5
                  ? { right: `calc(${percent(1 - marker.x)} - 6px)` }
                  : { left: `calc(${percent(marker.x)} - 6px)` }
              }
            >
              <Rocket className="size-4 shrink-0 text-deploy" aria-hidden="true" />
              <span className="line-clamp-2 leading-tight">
                <strong>{marker.title}</strong> went live
              </span>
            </p>
          </div>
        )}
      </div>

      <div
        className="flex"
        role="img"
        aria-label={`Bar chart of errors per minute. Highest: ${plural(busiest.errors, "error")} ${span(busiest)}. The table below has every number.`}
      >
        <div aria-hidden="true" className="relative w-9 shrink-0 text-xs text-faded sm:w-10">
          {[top, top / 2, 0].map((tick) => (
            <span
              key={tick}
              className="absolute right-2 translate-y-1/2"
              style={{ bottom: percent(tick / top) }}
            >
              {tick.toLocaleString("en")}
            </span>
          ))}
        </div>
        <div
          aria-hidden="true"
          className="relative mr-1 h-56 flex-1 touch-pan-y border-b border-ink/40"
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerLeave={(event) => event.pointerType === "mouse" && setPicked(null)}
        >
          {[top, top / 2].map((tick) => (
            <span
              key={tick}
              className="absolute inset-x-0 border-t border-grid"
              style={{ bottom: percent(tick / top) }}
            />
          ))}
          {picked != null && (
            <span
              className="absolute inset-y-0 bg-grid/40"
              style={{ left: percent(picked / bars.length), width: percent(1 / bars.length) }}
            />
          )}
          <div className="absolute inset-0 flex items-end">
            {bars.map((bar) => (
              <span key={bar.start} className="flex h-full flex-1 items-end justify-center px-px">
                <span
                  className="w-full max-w-6 rounded-t bg-alarm"
                  // A bar with any errors is always tall enough to see.
                  style={{ height: percent(bar.perMinute / top), minHeight: bar.errors > 0 ? 3 : 0 }}
                />
              </span>
            ))}
          </div>
          <span
            className="absolute inset-x-0 border-t border-dashed border-ink"
            style={{ bottom: percent(limit / top) }}
          />
          <span
            className="absolute left-1.5 bg-sheet/90 px-1 text-xs"
            style={{ bottom: `calc(${percent(limit / top)} + 4px)` }}
          >
            Incident above {limit.toLocaleString("en", { maximumFractionDigits: 1 })}
          </span>
          {marker && (
            <span
              className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-deploy"
              style={{ left: percent(marker.x) }}
            />
          )}
        </div>
      </div>
      <div aria-hidden="true" className="mt-1.5 mr-1 ml-9 flex justify-between text-xs text-faded sm:ml-10">
        <span>{hoursMinutes(from)}</span>
        <span>{hoursMinutes((from + to) / 2)}</span>
        <span>{hoursMinutes(to)}</span>
      </div>

      <div className="mt-3">
        <Disclosure label="Show the numbers">
          <table className="text-left text-sm">
            <thead>
              <tr className="border-b border-grid">
                <th className="py-1.5 pr-10 font-normal text-faded">From</th>
                <th className="py-1.5 font-normal text-faded">Errors</th>
              </tr>
            </thead>
            <tbody>
              {bars.map((bar) => (
                <tr key={bar.start} className={bar.errors > 0 ? "font-bold" : ""}>
                  <td className="py-0.5 pr-10">{formatClock(bar.start)}</td>
                  <td className="py-0.5">{bar.errors.toLocaleString("en")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Disclosure>
      </div>
    </figure>
  );
}

const span = (bar: Bar) => `between ${formatClock(bar.start)} and ${formatClock(bar.end)}`;
