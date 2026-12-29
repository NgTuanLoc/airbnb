import { screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { bookings } from "../test/fixtures";
import { renderApp } from "../test/render";
import { sessionRoute, stubApi } from "../test/stub-api";

const SERVICES = [
  { name: "api", status: "healthy", latencyMs: 12 },
  { name: "audit", status: "unhealthy", latencyMs: 40 },
  { name: "payments", status: "down", latencyMs: 2000 },
];

test("the header lists the six pages and marks the open one", async () => {
  stubApi({ "/api/session": { siteUrl: "http://site.test" }, "/api/services": [] });
  renderApp("/");

  const pages = await screen.findByRole("navigation", { name: "Pages" });
  expect(
    within(pages)
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual(["Overview", "Activity", "Rooms", "Bookings", "Income", "Accounts"]);
  expect(within(pages).getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
  expect(within(pages).getByRole("link", { name: "Rooms" })).not.toHaveAttribute("aria-current");
});

test("the header search looks in the section that's open, and keeps the focus as it goes there", async () => {
  stubApi({
    "/api/session": { siteUrl: "http://site.test" },
    "/api/services": [],
    "/api/admin/bookings": bookings,
  });
  const { router, user } = renderApp("/bookings/bk_1");

  const search = await screen.findByRole("searchbox", { name: "Search bookings" });
  await user.type(search, "maria");

  await vi.waitFor(() => expect(router.state.location.pathname).toBe("/bookings"));
  expect(router.state.location.search).toEqual({ search: "maria" });
  expect(screen.getByRole("navigation", { name: "Pages" })).toContainElement(
    screen.getByRole("link", { name: "Bookings", current: "page" }),
  );
  expect(screen.getByRole("searchbox", { name: "Search bookings" })).toHaveFocus();
});

test("away from bookings and accounts, the header search looks for rooms", async () => {
  stubApi({ "/api/session": { siteUrl: "http://site.test" }, "/api/services": [] });
  const { router, user } = renderApp("/income");

  await user.type(await screen.findByRole("searchbox", { name: "Search rooms" }), "loft{Enter}");

  await vi.waitFor(() => expect(router.state.location.pathname).toBe("/rooms"));
  expect(router.state.location.search).toEqual({ search: "loft" });
});

test("the round button names the services' state and opens their lights with a word each", async () => {
  stubApi({ "/api/session": { siteUrl: "http://site.test" }, "/api/services": SERVICES });
  const { user } = renderApp("/");

  const menu = await screen.findByRole("button", { name: /^Services, theme and sign out/ });
  await waitFor(() => expect(menu).toHaveAccessibleName("Services, theme and sign out: 1 unhealthy, 1 down"));
  expect(menu).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("list", { name: "Services" })).toBeNull();

  await user.click(menu);

  expect(menu).toHaveAttribute("aria-expanded", "true");
  const [api, audit, payments] = within(screen.getByRole("list", { name: "Services" })).getAllByRole("listitem");
  expect(api).toHaveTextContent(/api.*Up/);
  expect(audit).toHaveTextContent(/audit.*Unhealthy/);
  expect(payments).toHaveTextContent(/payments.*Down/);

  await user.keyboard("{Escape}");

  expect(screen.queryByRole("list", { name: "Services" })).toBeNull();
  expect(menu).toHaveFocus();
});

test("a click outside closes the menu", async () => {
  stubApi({ "/api/session": { siteUrl: "http://site.test" }, "/api/services": SERVICES });
  const { user } = renderApp("/");
  await user.click(await screen.findByRole("button", { name: /^Services, theme and sign out/ }));

  await user.click(screen.getByRole("navigation", { name: "Pages" }));

  expect(screen.queryByRole("list", { name: "Services" })).toBeNull();
});

test("with every service up, the button says so", async () => {
  stubApi({ "/api/session": { siteUrl: "http://site.test" }, "/api/services": SERVICES.slice(0, 1) });
  renderApp("/");

  expect(await screen.findByRole("button", { name: "Services, theme and sign out: all up" })).toBeInTheDocument();
});

test("sign out ends the session and goes to sign in", async () => {
  const session = sessionRoute(204, true);
  const methods: string[] = [];
  stubApi({
    "/api/session": (url: URL, init?: RequestInit) => {
      methods.push(init?.method ?? "GET");
      return session(url, init);
    },
    "/api/services": [],
  });
  const { router, user } = renderApp("/");

  await user.click(await screen.findByRole("button", { name: /^Services, theme and sign out/ }));
  await user.click(screen.getByRole("button", { name: "Sign out" }));

  await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
  expect(router.state.location.search).toEqual({});
  expect(methods).toContain("DELETE");
});

test("the console is dark until the operator picks light in the menu, and keeps the choice", async () => {
  stubApi({ "/api/session": { siteUrl: "http://site.test" }, "/api/services": [] });
  const { user } = renderApp("/");
  await user.click(await screen.findByRole("button", { name: /^Services, theme and sign out/ }));

  const theme = screen.getByRole("group", { name: "Theme" });
  expect(within(theme).getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
  expect(within(theme).getByRole("button", { name: "Light" })).toHaveAttribute("aria-pressed", "false");

  await user.click(within(theme).getByRole("button", { name: "Light" }));

  expect(document.documentElement.dataset.theme).toBe("light");
  expect(localStorage.getItem("admin-theme")).toBe("light");
  expect(within(theme).getByRole("button", { name: "Light" })).toHaveAttribute("aria-pressed", "true");

  await user.click(within(theme).getByRole("button", { name: "Dark" }));

  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(localStorage.getItem("admin-theme")).toBe("dark");
});

test("the menu shows the theme picked earlier on this browser", async () => {
  localStorage.setItem("admin-theme", "light");
  stubApi({ "/api/session": { siteUrl: "http://site.test" }, "/api/services": [] });
  const { user } = renderApp("/");

  await user.click(await screen.findByRole("button", { name: /^Services, theme and sign out/ }));

  expect(screen.getByRole("button", { name: "Light" })).toHaveAttribute("aria-pressed", "true");
});
