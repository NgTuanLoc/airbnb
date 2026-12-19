import { expect, test } from "@playwright/test";

test("an unknown address shows our page, with the way home", async ({ page }) => {
  const response = await page.goto("/no-such-page");

  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "We can't find that page" })).toBeVisible();
  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(page).toHaveURL("/");
});

test("an error in the browser is reported to the server", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const report = page.waitForResponse("**/api/client-errors");

  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error("thrown by the e2e test");
    });
  });

  const response = await report;
  expect(response.status()).toBe(204);
  expect(response.request().postDataJSON()).toMatchObject({ message: "Error: thrown by the e2e test", path: "/" });
});
