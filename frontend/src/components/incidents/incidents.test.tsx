import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, expect, it, vi } from "vitest";
import { makeIncident, makePostmortem } from "@/mocks/data";
import { server } from "@/mocks/server";
import { renderWithProviders } from "@/test/render";
import { IncidentList } from "./IncidentList";
import { IncidentView } from "./IncidentView";

const address = vi.hoisted(() => ({ query: "" }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ project: "demo", id: "incident-1" }),
  useSearchParams: () => new URLSearchParams(address.query),
}));

beforeEach(() => {
  address.query = "";
});

const incident = (changes: Parameters<typeof makeIncident>[0]) =>
  server.use(http.get("*/api/incidents/:id", () => HttpResponse.json(makeIncident(changes))));

it("opens with the cause and the reasons, in plain words", async () => {
  renderWithProviders(<IncidentView />);
  expect(await screen.findByRole("heading", { level: 1, name: "PaymentTimeout" })).toBeVisible();
  expect(screen.getByText("Happening now")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Reduce payment timeout" })).toBeVisible();
  expect(screen.getByText("Changed shoplite/app/payment.py, where the error was raised")).toBeVisible();
  expect(screen.getByText(/Very strong match/)).toHaveTextContent("93 of 100");
});

it("keeps the other suspects behind a click", async () => {
  const [top] = makeIncident().suspects;
  incident({ suspects: [top, { ...top, event_id: "other", title: "New button colour", score: 30 }] });
  renderWithProviders(<IncidentView />);
  const more = await screen.findByText("1 other change we checked");
  expect(more.closest("details")).not.toHaveAttribute("open");
  await userEvent.click(more);
  expect(screen.getByText("New button colour")).toBeVisible();
  expect(screen.getByText(/Weak match/)).toBeVisible();
});

it("says so when no change explains the incident", async () => {
  incident({ suspects: [] });
  renderWithProviders(<IncidentView />);
  expect(await screen.findByText("No recent change explains it")).toBeVisible();
});

it("shows the chart, its numbers and an example under Errors", async () => {
  address.query = "tab=errors";
  renderWithProviders(<IncidentView />);
  expect(await screen.findByRole("img", { name: /Highest: 40 errors/ })).toBeVisible();
  expect(screen.getByText("No answer within 50 ms")).toBeVisible();
  await userEvent.click(screen.getByText("Show the numbers"));
  const table = screen.getByRole("table");
  expect(within(table).getAllByRole("row")).toHaveLength(21);
  expect(within(table).getByRole("cell", { name: "40" })).toBeVisible();
});

it.each([404, 422])("explains an unknown incident (%i)", async (status) => {
  server.use(http.get("*/api/incidents/:id", () => new HttpResponse(null, { status })));
  renderWithProviders(<IncidentView />);
  expect(await screen.findByRole("heading", { name: "This incident doesn’t exist" })).toBeVisible();
});

it("lists incidents with their state and likely cause", async () => {
  renderWithProviders(<IncidentList />);
  expect(await screen.findByRole("link", { name: "PaymentTimeout" })).toHaveAttribute(
    "href",
    "/p/demo/incidents/incident-1",
  );
  expect(screen.getByText("Happening now")).toBeVisible();
  expect(screen.getByText("Most likely caused by “Reduce payment timeout”")).toBeVisible();
});

it("explains an empty list", async () => {
  server.use(http.get("*/api/incidents", () => HttpResponse.json({ incidents: [], count: 0 })));
  renderWithProviders(<IncidentList />);
  expect(await screen.findByText("No incidents so far")).toBeVisible();
});

it("writes a report whose numbers open the facts behind it", async () => {
  Element.prototype.scrollIntoView = vi.fn();
  address.query = "tab=report";
  renderWithProviders(<IncidentView />);
  await userEvent.click(await screen.findByRole("button", { name: "Write the report" }));

  expect(await screen.findByText(/Payments failed 40 times/)).toBeVisible();
  expect(screen.getByText(/Written by Google Gemini/)).toBeVisible();
  expect(screen.queryByRole("button", { name: /Write/ })).not.toBeInTheDocument();
  expect(screen.queryByText(/40 errors happened in 1 minute/)).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Fact 1" }));
  expect(screen.getByText(/40 errors happened in 1 minute/).closest("li")).toHaveFocus();
  expect(screen.getByRole("link", { name: "Show on the timeline" })).toHaveAttribute(
    "href",
    "/p/demo/timeline#event-first",
  );
});

it("says when a report was made without AI, and lets you try again", async () => {
  address.query = "tab=report";
  const report = makePostmortem({ written_by: "template", model: null, can_rewrite: true });
  server.use(http.get("*/api/incidents/:id/postmortem", () => HttpResponse.json(report)));
  renderWithProviders(<IncidentView />);
  expect(await screen.findByText("Filled in from a template, without AI.")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Write it again" }));
  expect(await screen.findByText(/Written by Google Gemini/)).toBeVisible();
});

it("explains when the report couldn't be written", async () => {
  address.query = "tab=report";
  server.use(http.post("*/api/incidents/:id/postmortem", () => new HttpResponse(null, { status: 503 })));
  renderWithProviders(<IncidentView />);
  await userEvent.click(await screen.findByRole("button", { name: "Write the report" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("couldn’t be written");
  expect(screen.getByRole("button", { name: "Write the report" })).toBeEnabled();
});

it("waits when someone else is already having it written", async () => {
  address.query = "tab=report";
  server.use(http.post("*/api/incidents/:id/postmortem", () => new HttpResponse(null, { status: 409 })));
  renderWithProviders(<IncidentView />);
  await userEvent.click(await screen.findByRole("button", { name: "Write the report" }));
  expect(await screen.findByRole("button", { name: "Writing the report…" })).toBeDisabled();
});
