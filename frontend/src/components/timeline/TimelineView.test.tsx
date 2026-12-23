import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, expect, it, vi } from "vitest";
import { server } from "@/mocks/server";
import { renderWithProviders } from "@/test/render";
import { TimelineView } from "./TimelineView";

const address = vi.hoisted(() => ({ query: "" }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ project: "demo" }),
  usePathname: () => "/p/demo/timeline",
  useSearchParams: () => new URLSearchParams(address.query),
}));

beforeEach(() => {
  address.query = "";
});

it("tells the story: commit, deploy, errors, incident and its likely cause", async () => {
  renderWithProviders(<TimelineView />);
  expect(await screen.findByText("PaymentTimeout, 2 times in 3 seconds")).toBeVisible();
  expect(screen.getByText("Deployed")).toBeVisible();
  expect(await screen.findByText("Incident open: PaymentTimeout")).toBeVisible();
  expect(screen.getByText("40 errors. Normally there are none.")).toBeVisible();
  expect(screen.getByRole("link", { name: "See the evidence" })).toHaveAttribute("href", "/p/demo/incidents/incident-1");
  expect(screen.getByText(/score 93 of 100/)).toBeVisible();
  expect(screen.getByText("Something is broken: PaymentTimeout")).toBeVisible();
  expect(screen.getByRole("link", { name: "abcdef1" })).toHaveAttribute(
    "href",
    "https://github.com/me/shop/commit/abcdef1234",
  );
});

it("opens the list of changed files", async () => {
  renderWithProviders(<TimelineView />);
  await userEvent.click(await screen.findByText("2 files changed"));
  expect(screen.getByText("README.md")).toBeVisible();
});

it("hides the kinds named in the address, and writes changes back to it", async () => {
  address.query = "hide=error";
  const replaceState = vi.spyOn(window.history, "replaceState");
  renderWithProviders(<TimelineView />);
  expect(await screen.findByText("Deployed")).toBeVisible();
  expect(screen.queryByText(/2 times/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Errors" })).toHaveAttribute("aria-pressed", "false");

  await userEvent.click(screen.getByRole("button", { name: "Tests" }));
  expect(replaceState).toHaveBeenCalledWith(null, "", "/p/demo/timeline?hide=error,ci");
});

it("offers a way back when the filters hide everything", async () => {
  address.query = "hide=commit,ci,deploy,error";
  renderWithProviders(<TimelineView />);
  expect(await screen.findByRole("button", { name: "Show everything" })).toBeVisible();
});

it("explains an empty timeline", async () => {
  server.use(http.get("*/api/timeline", () => HttpResponse.json({ events: [], count: 0 })));
  renderWithProviders(<TimelineView />);
  expect(await screen.findByText("Nothing recorded yet")).toBeVisible();
});

it("lets you try again after a failure", async () => {
  server.use(http.get("*/api/timeline", () => new HttpResponse(null, { status: 502 }), { once: true }));
  renderWithProviders(<TimelineView />);
  await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
  await waitFor(() => expect(screen.getByText("Deployed")).toBeVisible());
});
