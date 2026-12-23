import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, expect, it, vi } from "vitest";
import { countLastDay } from "@/lib/overview";
import { makeEvent, makeIncident, makeProject } from "@/mocks/data";
import { server } from "@/mocks/server";
import { renderWithProviders } from "@/test/render";
import { OverviewView } from "./OverviewView";

const address = vi.hoisted(() => ({ project: "project-1" }));
vi.mock("next/navigation", () => ({ useParams: () => ({ project: address.project }) }));

beforeEach(() => {
  address.project = "project-1";
});

const incidents = (...list: ReturnType<typeof makeIncident>[]) =>
  server.use(http.get("*/api/incidents", () => HttpResponse.json({ incidents: list, count: list.length })));
const project = (changes: Parameters<typeof makeProject>[0]) =>
  server.use(http.get("*/api/projects/current", () => HttpResponse.json(makeProject(changes))));

it("puts a problem first, with its cause and one clear next step", async () => {
  renderWithProviders(<OverviewView />);
  expect(await screen.findByText("Something is broken: PaymentTimeout")).toBeVisible();
  expect(screen.getByText(/Most likely caused by “Reduce payment timeout”/)).toBeVisible();
  // Only once on the page, although the timeline also contains the incident.
  expect(screen.getAllByRole("link", { name: "See what happened" })).toHaveLength(1);
});

it("says all is fine when errors are reported and nothing is open", async () => {
  incidents(makeIncident({ status: "resolved" }));
  project({ has_key: true });
  renderWithProviders(<OverviewView />);
  expect(await screen.findByText("Everything looks fine")).toBeVisible();
  expect(screen.getByRole("link", { name: "See the last incident" })).toBeVisible();
});

it("never claims all is fine when the app can't report errors yet", async () => {
  incidents();
  project({ has_key: false });
  renderWithProviders(<OverviewView />);
  expect(await screen.findByText("Not watching for errors yet")).toBeVisible();
  expect(screen.queryByText("Everything looks fine")).not.toBeInTheDocument();
});

it("shows the next step of the setup", async () => {
  const events = [makeEvent("github", "commit", 0, { message: "Hello" })];
  server.use(http.get("*/api/timeline", () => HttpResponse.json({ events, count: 1 })));
  incidents();
  renderWithProviders(<OverviewView />);
  expect(await screen.findByText("2 of 3 done")).toBeVisible();
  expect(screen.getByRole("link", { name: "Set it up" })).toHaveAttribute("href", "/p/project-1/setup");
});

it("has no setup in the demo", async () => {
  address.project = "demo";
  incidents();
  renderWithProviders(<OverviewView />);
  expect(await screen.findByText("Everything looks fine")).toBeVisible();
  expect(screen.queryByText("Finish setting up")).not.toBeInTheDocument();
});

it("counts only the last 24 hours, and only deploys that went live", () => {
  const events = [
    makeEvent("github", "commit", 0),
    makeEvent("deploy", "deploy_success", 0),
    makeEvent("deploy", "deploy_created", 0),
    makeEvent("error", "Oops", -60),
    makeEvent("error", "Oops", -60 * 25),
  ];
  const now = Date.parse(events[0].occurred_at);
  expect(countLastDay(events, now)).toEqual({ commits: 1, deploys: 1, errors: 1 });
});
