import { screen, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";
import { renderApp } from "./test/render";
import { sessionRoute, stubApi } from "./test/stub-api";

test("without a session every page sends the operator to sign in and back", async () => {
  stubApi({ "/api/session": sessionRoute(), "/api/services": [] });
  const { router, user } = renderApp("/income?range=90d");

  await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
  expect(router.state.location.search).toEqual({ next: "/income?range=90d" });

  await user.type(screen.getByLabelText("Password"), "correct-horse-battery");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  await waitFor(() => expect(router.state.location.href).toBe("/income?range=90d"));
});

test("a 401 on a later query signs the operator out", async () => {
  stubApi({
    "/api/session": { siteUrl: "http://site.test" },
    "/api/services": () => new Response(null, { status: 401 }),
  });
  const { router } = renderApp("/rooms");

  await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
  expect(router.state.location.search).toEqual({ next: "/rooms" });
});
