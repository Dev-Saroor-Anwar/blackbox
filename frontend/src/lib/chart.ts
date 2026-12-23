import type { Incident, IncidentErrors } from "@/services/api";

export type Bar = { start: number; end: number; errors: number; perMinute: number };

/** Everything the error chart draws, as fractions from 0 to 1 of its width and height. */
export function layoutChart(data: IncidentErrors, incident: Incident) {
  const width = data.bucket_minutes * 60_000;
  const bars: Bar[] = data.buckets.map((bucket) => {
    const start = Date.parse(bucket.start);
    return { start, end: start + width, errors: bucket.errors, perMinute: bucket.errors / data.bucket_minutes };
  });
  const from = bars[0].start;
  const to = bars[bars.length - 1].end;
  const peak = Math.max(...bars.map((bar) => bar.perMinute));
  const top = niceCeiling(Math.max(peak, incident.threshold_per_minute));
  const position = (time: number) => (time - from) / (to - from);

  // Show when the likeliest cause went live, if that's inside the chart.
  const suspect = incident.suspects[0];
  const live = suspect?.deployed_at ? Date.parse(suspect.deployed_at) : NaN;
  const marker = live >= from && live <= to ? { time: live, x: position(live), title: suspect.title } : null;

  return { bars, from, to, top, limit: incident.threshold_per_minute, marker };
}

/** The next round number (10, 12, 16, 20, 40…) that is even, so the middle line is a whole number. */
export function niceCeiling(value: number) {
  if (value <= 2) return 2;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 1.2, 1.6, 2, 4, 6, 8, 10]) {
    const candidate = Math.round(step * magnitude * 10) / 10;
    if (candidate >= value && candidate % 2 === 0) return candidate;
  }
  return 10 * magnitude;
}
