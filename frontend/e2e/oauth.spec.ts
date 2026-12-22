import type { Page } from "@playwright/test";
import { expect, test } from "./helpers";

// Google, GitHub and SSO sign in through real providers under Aspire (the AppHost smoke test signs in through Keycloak),
// so the browser suite checks only what needs no provider.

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
