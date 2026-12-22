import { createListing, expect, expectNoHorizontalScroll, register, signIn, signUp, test, unlist } from "./helpers";

test("the hamburger sheet closes on Escape and navigates", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const trigger = page.getByRole("button", { name: "Open menu" });
  await trigger.click();
  const sheet = page.getByRole("dialog", { name: "Menu" });
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await sheet.getByRole("link", { name: /experiences/i }).click();
  await expect(page).toHaveURL(/\/experiences$/, { timeout: 30000 });
});

test("mobile search lands on filtered results", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: /start your search/i }).click();
  const dialog = page.getByRole("dialog", { name: "Search" });
  await dialog.getByRole("button", { name: "Aspen" }).click();
  await dialog.getByRole("button", { name: "Next month" }).click();
  const days = dialog.locator("[data-calendar-day]:not(:disabled)");
  await days.nth(3).click();
  await days.nth(5).click();
  await dialog.getByRole("button", { name: /^who/i }).click();
  await dialog.getByRole("button", { name: "Increase adults" }).click();
  await dialog.getByRole("button", { name: "Increase adults" }).click();
  await dialog.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/\/s\/Aspen\?guests=2&checkIn=\d{4}-\d{2}-\d{2}&checkOut=\d{4}-\d{2}-\d{2}/, { timeout: 30000 });
  await expect(page.locator('a[href^="/rooms/"]').first()).toBeVisible({ timeout: 30000 });
});

test("the sticky bar checks availability and reserves", async ({ page }) => {
  await signUp(page, "/rooms/l1");
  const bar = page.getByRole("region", { name: "Reservation summary" });
  await expect(bar).toBeVisible();
  await bar.getByRole("button", { name: "Check availability" }).click();
  await expect(page.locator("#reserve [data-calendar-day]:not(:disabled)").first()).toBeFocused();

  await page.locator("#reserve").getByRole("button", { name: "Next month" }).click();
  const days = page.locator("#reserve [data-calendar-day]:not(:disabled)");
  await days.nth(2).click();
  await days.nth(4).click();
  await bar.getByRole("link", { name: "Reserve" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Confirm and pay" })).toBeVisible({ timeout: 30000 });
});

for (const path of ["/", "/s/Aspen", "/rooms/l1", "/experiences", "/services", "/host", "/login"]) {
  test(`${path} has no horizontal scroll on a phone`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalScroll(page);
  });
}

test("/host/listings has no horizontal scroll on a phone with a listing row", async ({ page }) => {
  const host = await register(page.request);
  // Unlisted at once: the row still shows, and the place stays out of search.
  await unlist(page.request, host, (await createListing(page.request, host)).id);
  await signIn(page, host);
  await page.goto("/host/listings");
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Unlisted")).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("tapping the cover opens the photo viewer, and a swipe moves to the next photo", async ({ page }) => {
  await page.goto("/rooms/l1");
  await page.waitForLoadState("networkidle");

  await page.getByRole("button", { name: /^Open photo 1 of/ }).click();
  const viewer = page.getByRole("dialog", { name: /^Photos of/ });
  await expect(viewer.getByText(/^1 \/ \d+$/)).toBeVisible();

  // A swipe scrolls the snap track by one slide; the counter follows the slide in view.
  await viewer.getByRole("group", { name: /^Photo 1 of/ }).locator("xpath=..").evaluate((track) =>
    track.scrollBy({ left: track.clientWidth, behavior: "instant" }),
  );
  await expect(viewer.getByText(/^2 \/ \d+$/)).toBeVisible();

  await viewer.getByRole("button", { name: "Close" }).click();
  await expect(viewer).toBeHidden();
});
