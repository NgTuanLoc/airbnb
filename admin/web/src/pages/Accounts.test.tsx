import { screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { accounts } from "../test/fixtures";
import { listAnswer } from "../test/lists";
import { renderApp } from "../test/render";
import { sessionRoute, stubApi } from "../test/stub-api";

test("accounts search through the URL and show who with their initials, email, joined and sign-in methods", async () => {
  const api = stubApi({
    "/api/session": sessionRoute(204, true),
    "/api/services": [],
    "/api/admin/accounts": listAnswer(accounts, { text: "name" }),
  });
  const { router, user } = renderApp("/accounts");

  const tom = await screen.findByRole("link", { name: "Tom Ito" });
  expect(tom).toHaveAttribute("href", "/accounts/usr_tom");
  const row = tom.closest("tr") as HTMLElement;
  for (const text of ["tom@example.com", "21 Dec 2026", "Password, GitHub"]) expect(row).toHaveTextContent(text);
  expect(within(row).getByRole("rowheader")).toHaveTextContent("Tom Itotom@example.com");
  expect(within(row).getByText("TI")).toHaveAttribute("aria-hidden", "true");
  expect(
    within(screen.getByRole("link", { name: "Maria Silva" }).closest("tr") as HTMLElement).getByText("Google"),
  ).toBeInTheDocument();

  await user.type(screen.getByRole("searchbox", { name: "Search accounts" }), "tom");

  await vi.waitFor(() => expect(router.state.location.search).toEqual({ search: "tom" }));
  expect(
    api.calls
      .filter((url) => url.pathname === "/api/admin/accounts")
      .at(-1)
      ?.searchParams.get("search"),
  ).toBe("tom");
  await vi.waitFor(() => expect(screen.queryByRole("link", { name: "Maria Silva" })).toBeNull());
});
