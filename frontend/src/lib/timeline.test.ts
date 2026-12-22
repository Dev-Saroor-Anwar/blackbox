import { describe, expect, it } from "vitest";
import { makeEvent, makeIncident, sampleEvents } from "@/mocks/data";
import { buildEntries, groupByDay } from "./timeline";

describe("buildEntries", () => {
  it("joins the steps of one deploy and measures how long it took", () => {
    const deploys = buildEntries(sampleEvents(), []).filter((e) => e.kind === "deploy");
    expect(deploys).toHaveLength(1);
    expect(deploys[0]).toMatchObject({ state: "success", tookMs: 60_000 });
  });

  it("keeps deploys with the same number in different repositories apart", () => {
    const events = ["me/a", "me/b"].map((repo) =>
      makeEvent("deploy", "deploy_success", 1, { deployment_id: 7, repo }),
    );
    expect(buildEntries(events, [])).toHaveLength(2);
  });

  it("joins a burst of errors, even with something else in between", () => {
    const events = [
      makeEvent("error", "PaymentTimeout", 1.5),
      makeEvent("github", "commit", 1.2),
      makeEvent("error", "PaymentTimeout", 1),
      makeEvent("error", "NotFound", 0.9),
      makeEvent("error", "PaymentTimeout", 0.8),
    ];
    const errors = buildEntries(events, []).filter((e) => e.kind === "error");
    expect(errors.map((e) => [e.type, e.count])).toEqual([
      ["NotFound", 1],
      ["PaymentTimeout", 3],
    ]);
  });

  it("splits errors that are more than a minute apart", () => {
    const events = [makeEvent("error", "NotFound", 5), makeEvent("error", "NotFound", 3.5)];
    expect(buildEntries(events, [])).toHaveLength(2);
  });

  it("puts an incident above the errors that caused it", () => {
    const kinds = buildEntries(sampleEvents(), [makeIncident()]).map((e) => e.kind);
    expect(kinds).toEqual(["incident", "error", "deploy", "commit"]);
  });

  it("leaves out incidents older than the events shown", () => {
    const old = makeIncident({ detected_at: "2026-12-01T00:00:00Z" });
    expect(buildEntries(sampleEvents(), [old]).some((e) => e.kind === "incident")).toBe(false);
  });

  it("survives odd payloads and refuses links that aren't web addresses", () => {
    const [entry] = buildEntries(
      [makeEvent("github", "commit", 1, { message: 5, files: "x", url: "javascript:alert(1)" })],
      [],
    );
    expect(entry).toMatchObject({ title: "Commit without a message", files: [], url: null });
  });
});

it("groups entries by day", () => {
  const entries = buildEntries([makeEvent("github", "commit", 0), makeEvent("github", "commit", -2880)], []);
  const days = groupByDay(entries, entries[0].time);
  expect(days.map((d) => d.label)).toEqual(["Today", "Sunday 20 December"]);
});
