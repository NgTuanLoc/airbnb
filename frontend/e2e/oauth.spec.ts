import type { Page } from "@playwright/test";
import { expect, test } from "./helpers";

// Google and GitHub sign in through real providers, so the browser suite checks only what needs none, and enterprise
// SSO through Keycloak, Acme Corp's identity provider, once it runs: it waits for its Start button under `aspire run`,
// and the AppHost smoke test starts it and says so (E2E_KEYCLOAK).

// Next's route announcer is a role="alert" too, so page messages are looked up inside <main>.
const alertIn = (page: Page) => page.getByRole("main").getByRole("alert");

test("Continue with SSO says when a work email's domain has no single sign-on", async ({ page }) => {
  await page.goto("/login?next=%2Fwishlists");
  await page.getByRole("link", { name: "Continue with SSO" }).click();
  await expect(page).toHaveURL("/login/sso?next=%2Fwishlists", { timeout: 30000 });
  await page.waitForLoadState("networkidle");

  await page.getByLabel("Work email").fill("alex@example.com");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(alertIn(page)).toHaveText("Single sign-on isn't set up for that email's domain.");
});

test("enterprise SSO signs a work account in on the company's login page and comes back to next", async ({ page }) => {
  // Keycloak starts on its button, so under a plain `aspire run` nothing answers this login; the AppHost smoke test
  // starts it and says so with E2E_KEYCLOAK.
  test.skip(!process.env.E2E_KEYCLOAK, "Keycloak isn't running");
  await page.goto("/login/sso?next=%2Ftrips");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Work email").fill("alex@acme.test");
  await page.getByRole("button", { name: "Continue" }).click();

  // Keycloak's own login form (the Acme realm's demo user).
  await page.locator("#username").fill("alex@acme.test");
  await page.locator("#password").fill("acme-demo");
  await page.locator("#kc-login").click();

  await expect(page).toHaveURL("/trips", { timeout: 30000 });
  await expect(page.getByRole("heading", { level: 1, name: "Trips" })).toBeVisible();
});
