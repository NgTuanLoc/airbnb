import { expect, logIn, register, test } from "./helpers";

test("a logged-out heart asks to log in, then saves to a new wishlist and unsaves", async ({ page, request }) => {
  const { email } = await register(request);
  await page.goto("/");
  await page.getByRole("button", { name: "Save to wishlist" }).first().click();

  await expect(page).toHaveURL(/\/login\?next=%2F/);
  await logIn(page, email, "/");

  await page.getByRole("button", { name: "Save to wishlist" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Save to wishlist" });
  await dialog.getByLabel("Name").fill("Summer trip");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("button", { name: "Remove from wishlist" }).first()).toBeVisible();

  await page.goto("/wishlists");
  await page.getByRole("link", { name: /Summer trip/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Summer trip" })).toBeVisible({ timeout: 30000 });

  await page.getByRole("button", { name: "Remove from wishlist" }).first().click();
  await expect(page.getByRole("button", { name: "Save to wishlist" }).first()).toBeVisible();
});
