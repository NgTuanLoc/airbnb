import { expect, type Page } from "@playwright/test";

export const PASSWORD = "e2e-password";

// Signs in from the sign-in page and waits for the overview.
export async function signIn(page: Page) {
  await page.goto("/sign-in");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
}
