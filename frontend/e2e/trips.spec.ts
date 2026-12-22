import { expect, logIn, payWithTestCard, register, signUp, test } from "./helpers";

test("a guest books a stay and finds it under Trips", async ({ page, listing }) => {
  await signUp(page, `/rooms/${listing.id}`);

  await page.getByRole("button", { name: "Next month" }).click();
  const days = page.locator("#reserve [data-calendar-day]:not(:disabled)");
  await days.nth(2).click();
  await days.nth(3).click();

  await page.getByRole("link", { name: /^reserve$/i }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Confirm and pay" })).toBeVisible({ timeout: 30000 });
  await payWithTestCard(page);

  await expect(page.getByText("You're going to Aspen!")).toBeVisible({ timeout: 30000 });
  await page.goto("/trips");
  await expect(page.getByRole("link", { name: /Aspen/ }).first()).toBeVisible();
});

test("Trips asks a logged-out visitor to log in and comes back", async ({ page, request }) => {
  const { email } = await register(request);
  await page.goto("/trips");
  await expect(page).toHaveURL(/\/login\?next=%2Ftrips/);
  await logIn(page, email, "/trips");
  await expect(page.getByRole("heading", { level: 1, name: "Trips" })).toBeVisible();
});
