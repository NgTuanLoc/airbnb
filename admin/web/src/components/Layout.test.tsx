import { screen, waitFor, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { renderApp } from "../test/render";
import { sessionRoute, stubApi } from "../test/stub-api";

test("the rail lists the six pages and each service's light with a word", async () => {
  stubApi({
    "/api/session": { siteUrl: "http://site.test" },
    "/api/services": [
      { name: "api", status: "healthy", latencyMs: 12 },
      { name: "audit", status: "unhealthy", latencyMs: 40 },
      { name: "payments", status: "down", latencyMs: 2000 },
    ],
  });
  renderApp("/");

  const pages = await screen.findByRole("navigation", { name: "Pages" });
  expect(within(pages).getAllByRole("link").map((link) => link.textContent)).toEqual(
    ["Overview", "Activity", "Rooms", "Bookings", "Income", "Accounts"],
  );
  expect(within(pages).getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
  const services = screen.getByRole("list", { name: "Services" });
  await waitFor(() => expect(within(services).getAllByRole("listitem")).toHaveLength(3));
  const [api, audit, payments] = within(services).getAllByRole("listitem");
  expect(api).toHaveTextContent(/api.*Up/);
  expect(audit).toHaveTextContent(/audit.*Unhealthy/);
  expect(payments).toHaveTextContent(/payments.*Down/);
});

test("the theme switch stores the choice and sets data-theme", async () => {
  stubApi({ "/api/session": { siteUrl: "http://site.test" }, "/api/services": [] });
  const { user } = renderApp("/");

  await user.selectOptions(await screen.findByLabelText("Theme"), "Dark");

  expect(localStorage.getItem("admin-theme")).toBe("dark");
  expect(document.documentElement.dataset.theme).toBe("dark");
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

  await user.click(await screen.findByRole("button", { name: "Sign out" }));

  await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
  expect(router.state.location.search).toEqual({});
  expect(methods).toContain("DELETE");
});
