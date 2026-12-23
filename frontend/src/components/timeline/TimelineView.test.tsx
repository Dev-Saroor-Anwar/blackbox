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
  expect(await screen.findByText("PaymentTimeout happened 2 times")).toBeVisible();
  expect(screen.getByText("Within 3 seconds")).toBeVisible();
  expect(screen.getByText("New version went live")).toBeVisible();
  expect(await screen.findByText("Incident: PaymentTimeout")).toBeVisible();
  expect(screen.getByText(/Most likely caused by/)).toHaveTextContent("Reduce payment timeout");
  expect(screen.getByRole("link", { name: "See what happened" })).toHaveAttribute(
    "href",
    "/p/demo/incidents/incident-1",
  );
});

it("keeps details closed until someone asks", async () => {
  renderWithProviders(<TimelineView />);
  const files = await screen.findByText("2 files changed");
  expect(files.closest("details")).not.toHaveAttribute("open");
  await userEvent.click(files);
  expect(screen.getByText("README.md")).toBeVisible();
  expect(screen.getByRole("link", { name: "Open abcdef1 on GitHub" })).toHaveAttribute(
    "href",
    "https://github.com/me/shop/commit/abcdef1234",
  );
});

it("shows only the kind named in the address, and writes changes back to it", async () => {
  address.query = "show=deploy";
  const replaceState = vi.spyOn(window.history, "replaceState");
  renderWithProviders(<TimelineView />);
  expect(await screen.findByText("New version went live")).toBeVisible();
  expect(screen.queryByText(/happened 2 times/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Deploys" })).toHaveAttribute("aria-pressed", "true");

  await userEvent.click(screen.getByRole("button", { name: "Errors" }));
  expect(replaceState).toHaveBeenCalledWith(null, "", "/p/demo/timeline?show=error");
  await userEvent.click(screen.getByRole("button", { name: "Everything" }));
  expect(replaceState).toHaveBeenLastCalledWith(null, "", "/p/demo/timeline");
});

it("offers a way back when nothing matches", async () => {
  address.query = "show=ci";
  renderWithProviders(<TimelineView />);
  expect(await screen.findByRole("button", { name: "Show everything" })).toBeVisible();
});

it("explains an empty timeline", async () => {
  server.use(http.get("*/api/timeline", () => HttpResponse.json({ events: [], count: 0 })));
  server.use(http.get("*/api/incidents", () => HttpResponse.json({ incidents: [], count: 0 })));
  renderWithProviders(<TimelineView />);
  expect(await screen.findByText("Nothing recorded yet")).toBeVisible();
});

it("lets you try again after a failure", async () => {
  server.use(http.get("*/api/timeline", () => new HttpResponse(null, { status: 502 }), { once: true }));
  renderWithProviders(<TimelineView />);
  await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
  await waitFor(() => expect(screen.getByText("New version went live")).toBeVisible());
});
