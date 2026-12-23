import { expect, it } from "vitest";
import { formatDuration, formatRate } from "./time";

it.each([[0, "none"], [0.05, "about 3 an hour"], [0.001, "about 1 an hour"], [12.4, "about 12 a minute"]])(
  "says %f errors a minute as %s",
  (rate, words) => expect(formatRate(rate)).toBe(words),
);

it.each([[0, "1 second"], [90_000, "2 minutes"], [7_200_000, "2 hours"], [172_800_000, "2 days"]])(
  "says %i ms as %s",
  (ms, words) => expect(formatDuration(ms)).toBe(words),
);
