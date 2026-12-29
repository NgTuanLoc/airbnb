import { screen, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";
import { renderApp } from "../test/render";
import { sessionRoute, stubApi } from "../test/stub-api";

async function signInAt(path: string, status: number) {
  stubApi({ "/api/session": sessionRoute(status), "/api/services": [] });
  const app = renderApp(path);
  await app.user.type(await screen.findByLabelText("Password"), "correct-horse-battery");
  await app.user.click(screen.getByRole("button", { name: "Sign in" }));
  return app;
}

test("a wrong password says so", async () => {
  await signInAt("/sign-in", 401);

  expect(await screen.findByRole("alert")).toHaveTextContent("That password isn't right.");
});

test("too many tries says to wait", async () => {
  await signInAt("/sign-in", 429);

  expect(await screen.findByRole("alert")).toHaveTextContent("Too many tries. Wait a minute, then try again.");
});

test("signing in goes to next", async () => {
  const { router } = await signInAt("/sign-in?next=%2Frooms%3Fpage%3D2", 204);

  await waitFor(() => expect(router.state.location.href).toBe("/rooms?page=2"));
});

test.each([
  "//evil.example",
  "https://evil.example",
  "javascript:alert(1)",
  "/\\evil.example",
  "/\t/evil.example",
  "/\n/evil.example",
])("sign-in ignores a next that leaves the console: %s", async (next) => {
  const { router } = await signInAt(`/sign-in?next=${encodeURIComponent(next)}`, 204);

  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
});
