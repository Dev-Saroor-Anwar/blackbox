import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import { makeIncident, makePostmortem } from "@/mocks/data";
import { server } from "@/mocks/server";
import { renderWithProviders } from "@/test/render";
import { IncidentList } from "./IncidentList";
import { IncidentView } from "./IncidentView";

vi.mock("next/navigation", () => ({ useParams: () => ({ project: "demo", id: "incident-1" }) }));

it("shows the cause, the reasons, the chart and an example error", async () => {
  renderWithProviders(<IncidentView />);
  expect(await screen.findByRole("heading", { level: 1, name: "PaymentTimeout" })).toBeVisible();
  expect(screen.getByText("Open incident")).toBeVisible();
  expect(screen.getByText("Most likely cause")).toBeVisible();
  expect(screen.getByText("Changed shoplite/app/payment.py, where the error was raised")).toBeVisible();
  expect(await screen.findByRole("img", { name: /Highest: 40 errors/ })).toBeVisible();
  expect(screen.getByText("No answer within 50 ms")).toBeVisible();
});

it("offers the chart's numbers as a table", async () => {
  renderWithProviders(<IncidentView />);
  await userEvent.click(await screen.findByText("Show the numbers"));
  const table = screen.getByRole("table");
  expect(within(table).getAllByRole("row")).toHaveLength(21);
  expect(within(table).getByRole("cell", { name: "40" })).toBeVisible();
});

it("says so when no change explains the incident", async () => {
  server.use(http.get("*/api/incidents/:id", () => HttpResponse.json(makeIncident({ suspects: [] }))));
  renderWithProviders(<IncidentView />);
  expect(await screen.findByText("No recent change explains it")).toBeVisible();
});

it.each([404, 422])("explains an unknown incident (%i)", async (status) => {
  server.use(http.get("*/api/incidents/:id", () => new HttpResponse(null, { status })));
  renderWithProviders(<IncidentView />);
  expect(await screen.findByRole("heading", { name: "This incident doesn’t exist" })).toBeVisible();
});

it("lists incidents with their state and likely cause", async () => {
  renderWithProviders(<IncidentList />);
  expect(await screen.findByRole("link", { name: "PaymentTimeout" })).toHaveAttribute("href", "/p/demo/incidents/incident-1");
  expect(screen.getByText("Open")).toBeVisible();
  expect(screen.getByText("Most likely cause: Reduce payment timeout")).toBeVisible();
});

it("explains an empty list", async () => {
  server.use(http.get("*/api/incidents", () => HttpResponse.json({ incidents: [], count: 0 })));
  renderWithProviders(<IncidentList />);
  expect(await screen.findByText("No incidents so far")).toBeVisible();
});

it("writes a report and links each statement to its fact", async () => {
  renderWithProviders(<IncidentView />);
  await userEvent.click(await screen.findByRole("button", { name: "Write the report" }));

  expect(await screen.findByText(/Payments failed 40 times/)).toBeVisible();
  expect(screen.getByRole("link", { name: "Fact 1" })).toHaveAttribute("href", "#fact-1");
  expect(screen.getByRole("link", { name: "Show on the timeline" })).toHaveAttribute("href", "/p/demo/timeline#event-first");
  expect(screen.getByText(/Written by Google Gemini/)).toBeVisible();
  expect(screen.queryByRole("button", { name: /Write/ })).not.toBeInTheDocument();
});

it("says when a report was made without AI, and lets you try again", async () => {
  const report = makePostmortem({ written_by: "template", model: null, can_rewrite: true });
  server.use(http.get("*/api/incidents/:id/postmortem", () => HttpResponse.json(report)));
  renderWithProviders(<IncidentView />);
  expect(await screen.findByText("Filled in from a template, without AI.")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Write it again" }));
  expect(await screen.findByText(/Written by Google Gemini/)).toBeVisible();
});

it("explains when the report couldn't be written", async () => {
  server.use(http.post("*/api/incidents/:id/postmortem", () => new HttpResponse(null, { status: 503 })));
  renderWithProviders(<IncidentView />);
  await userEvent.click(await screen.findByRole("button", { name: "Write the report" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("couldn’t be written");
  expect(screen.getByRole("button", { name: "Write the report" })).toBeEnabled();
});

it("waits when someone else is already having it written", async () => {
  server.use(http.post("*/api/incidents/:id/postmortem", () => new HttpResponse(null, { status: 409 })));
  renderWithProviders(<IncidentView />);
  await userEvent.click(await screen.findByRole("button", { name: "Write the report" }));
  expect(await screen.findByRole("button", { name: "Writing the report…" })).toBeDisabled();
});
