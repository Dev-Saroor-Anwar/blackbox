import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, expect, it, vi } from "vitest";
import { HomeActions } from "@/components/home/HomeActions";
import { UserMenu } from "@/components/UserMenu";
import { makeProject } from "@/mocks/data";
import { server } from "@/mocks/server";
import { renderWithProviders } from "@/test/render";
import { ProjectGate } from "./ProjectGate";
import { ProjectList } from "./ProjectList";
import { SetupView } from "./SetupView";

const address = vi.hoisted(() => ({ project: "project-1", path: "/p/project-1/timeline", query: "" }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ project: address.project }),
  usePathname: () => address.path,
  useSearchParams: () => new URLSearchParams(address.query),
}));

beforeEach(() => Object.assign(address, { project: "project-1", path: "/p/project-1/timeline", query: "" }));

const answer = (path: string, status: number) =>
  server.use(http.get(`*/api${path}`, () => new HttpResponse(null, { status })));
const loggedOut = () =>
  server.use(http.get("*/api/me", () => HttpResponse.json({ user: null, login_enabled: true })));

it("shows a project to its members", async () => {
  renderWithProviders(<ProjectGate>private things</ProjectGate>);
  expect(await screen.findByText("private things")).toBeVisible();
});

it("asks visitors to log in, and brings them back to the same page", async () => {
  answer("/projects/current", 401);
  renderWithProviders(<ProjectGate>private things</ProjectGate>);
  const login = await screen.findByRole("link", { name: "Continue with GitHub" });
  expect(login).toHaveAttribute("href", "/api/auth/login?next=%2Fp%2Fproject-1%2Ftimeline");
  expect(screen.queryByText("private things")).not.toBeInTheDocument();
});

it("doesn't show a project to people without access", async () => {
  answer("/projects/current", 404);
  renderWithProviders(<ProjectGate>private things</ProjectGate>);
  expect(await screen.findByText("You can’t see this repository")).toBeVisible();
  expect(screen.queryByText("private things")).not.toBeInTheDocument();
});

it("shows the demo to everyone straight away", () => {
  address.project = "demo";
  renderWithProviders(<ProjectGate>demo things</ProjectGate>);
  expect(screen.getByText("demo things")).toBeVisible();
});

it("lists repositories and says what is missing", async () => {
  renderWithProviders(<ProjectList />);
  expect(await screen.findByRole("link", { name: "riya/shop" })).toHaveAttribute(
    "href",
    "/p/project-1/overview",
  );
  expect(screen.getByText("Setup not finished")).toBeVisible();
  expect(screen.getByRole("link", { name: "Add or remove repositories" })).toBeVisible();
});

it("guides someone without repositories", async () => {
  server.use(
    http.get("*/api/projects", () => HttpResponse.json({ projects: [], install_url: "https://x.test" })),
  );
  renderWithProviders(<ProjectList />);
  expect(await screen.findByRole("link", { name: "Choose repositories" })).toHaveAttribute(
    "href",
    "https://x.test",
  );
});

it("shows a new key once", async () => {
  renderWithProviders(<SetupView />);
  expect(screen.queryByText("bbx_secret")).not.toBeInTheDocument();
  await userEvent.click(await screen.findByRole("button", { name: "Create a key" }));
  expect(await screen.findByText("bbx_secret")).toBeVisible();
  expect(screen.getByRole("button", { name: "Create a key", hidden: true }).parentElement).toHaveClass(
    "hidden",
  );
});

it("warns before a key is replaced", async () => {
  server.use(http.get("*/api/projects/current", () => HttpResponse.json(makeProject({ has_key: true }))));
  renderWithProviders(<SetupView />);
  expect(await screen.findByRole("button", { name: "Replace the key" })).toBeVisible();
  expect(screen.getByText(/stops the old one/)).toBeVisible();
});

it("first page offers both ways in, and explains a failed login", async () => {
  loggedOut();
  address.query = "login=cancelled";
  renderWithProviders(<HomeActions />);
  expect(screen.getByRole("link", { name: "Continue with GitHub" })).toBeVisible();
  expect(screen.getByRole("link", { name: "See the demo" })).toHaveAttribute("href", "/p/demo/overview");
  expect(screen.getByRole("alert")).toHaveTextContent("You cancelled logging in");
});

it("first page leads people who are logged in to their repositories", async () => {
  renderWithProviders(<HomeActions />);
  expect(await screen.findByRole("link", { name: "Open your repositories" })).toBeVisible();
});

it("menu offers to log in or out", async () => {
  const { unmount } = renderWithProviders(<UserMenu />);
  expect(await screen.findByRole("button", { name: "Log out" })).toBeVisible();
  unmount();
  loggedOut();
  renderWithProviders(<UserMenu />);
  expect(await screen.findByRole("link", { name: "Log in" })).toBeVisible();
});
