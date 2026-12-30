import { expect, test } from "./helpers";

test("a listing photo opens a viewer that pages through every photo and closes on Escape", async ({ page }) => {
  await page.goto("/rooms/l1");
  await page.waitForLoadState("networkidle");

  await page.getByRole("button", { name: /^Open photo 2 of/ }).click();
  const viewer = page.getByRole("dialog", { name: /^Photos of/ });
  await expect(viewer.getByText(/^2 \/ \d+$/)).toBeVisible();

  await viewer.getByRole("button", { name: "Next photo" }).click();
  await expect(viewer.getByText(/^3 \/ \d+$/)).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(viewer.getByText(/^2 \/ \d+$/)).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
});

test("Show all photos tours the place room by room, and a photo opens in the viewer", async ({ page }) => {
  await page.goto("/rooms/l1");
  await page.waitForLoadState("networkidle");

  await page.getByRole("link", { name: "Show all photos" }).click();
  await expect(page).toHaveURL(/\/rooms\/l1\/photos$/);
  const kitchen = page.getByRole("region", { name: "Kitchen" });
  await kitchen.getByRole("button", { name: "Open Kitchen photo 1" }).click();

  await expect(page.getByRole("dialog", { name: /^Photos of/ }).getByText("3 / 5")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("link", { name: "Back to listing" }).click();
  await expect(page).toHaveURL(/\/rooms\/l1$/);
});
