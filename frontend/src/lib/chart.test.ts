import { expect, it } from "vitest";
import { makeErrors, makeIncident } from "@/mocks/data";
import { layoutChart, niceCeiling } from "./chart";

it("places the moment the suspect went live", () => {
  const { marker, top } = layoutChart(makeErrors(), makeIncident());
  expect(marker?.x).toBeCloseTo(14 / 20);
  expect(top).toBe(40);
});

it("has no marker when the suspect went live before the chart starts, or never", () => {
  const [suspect] = makeIncident().suspects;
  for (const deployed_at of ["2026-12-22T08:00:00Z", null]) {
    const incident = makeIncident({ suspects: [{ ...suspect, deployed_at }] });
    expect(layoutChart(makeErrors(), incident).marker).toBeNull();
  }
});

it("averages wide buckets to a rate per minute", () => {
  const { bars } = layoutChart(makeErrors({ bucket_minutes: 4 }), makeIncident());
  expect(bars[15]).toMatchObject({ errors: 40, perMinute: 10 });
});

it("keeps the limit inside the chart when it is higher than the peak", () => {
  expect(layoutChart(makeErrors(), makeIncident({ threshold_per_minute: 55 })).top).toBe(60);
});

it.each([[0, 2], [5, 6], [9, 10], [40, 40], [41, 60], [103, 120], [130, 160], [1001, 1200]])(
  "rounds %i up to %i",
  (value, expected) => expect(niceCeiling(value)).toBe(expected),
);
