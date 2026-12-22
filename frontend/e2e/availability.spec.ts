import type { Locator, Page } from "@playwright/test";
import { expect, newPage, payWithTestCard, signUp, test } from "./helpers";

async function openMonth(page: Page, listingId: string, monthsAhead: number) {
  await page.goto(`/rooms/${listingId}`);
  await page.waitForLoadState("networkidle");
  const reserve = page.locator("#reserve");
  for (let i = 0; i < monthsAhead; i++) await reserve.getByRole("button", { name: "Next month" }).click();
  return reserve;
}

test("a booked night is blocked for other guests until the trip is cancelled", async ({ page: pageA, browser, listing }) => {
  const pageB = await newPage(browser);
  try {
    await signUp(pageA, "/");
    const reserveA = await openMonth(pageA, listing.id, 2);
    const days = reserveA.locator("[data-calendar-day]:not(:disabled)");
    const firstNight = ((await days.nth(2).textContent()) ?? "").trim();
    await days.nth(2).click();
    await days.nth(3).click();
    await reserveA.getByRole("link", { name: "Reserve" }).click();
    await payWithTestCard(pageA);
    await expect(pageA).toHaveURL(/\/trips\/[^/?]+\?confirmed=1/, { timeout: 30000 });

    const night = (reserve: Locator) => reserve.locator("[data-calendar-day]").filter({ hasText: new RegExp(`^${firstNight}$`) }).first();

    await signUp(pageB, "/");
    const reserveB = await openMonth(pageB, listing.id, 2);
    await expect(night(reserveB)).toBeDisabled();

    await pageA.getByRole("button", { name: "Cancel trip" }).click();
    const dialog = pageA.getByRole("dialog", { name: "Cancel this trip?" });
    await dialog.getByRole("button", { name: "Cancel trip" }).click();
    await expect(pageA.getByText("Cancelled").first()).toBeVisible({ timeout: 30000 });

    const reserveB2 = await openMonth(pageB, listing.id, 2);
    await expect(night(reserveB2)).toBeEnabled();

    // B can now book the released nights.
    const daysB = reserveB2.locator("[data-calendar-day]:not(:disabled)");
    await daysB.nth(2).click();
    await daysB.nth(3).click();
    await reserveB2.getByRole("link", { name: "Reserve" }).click();
    await payWithTestCard(pageB);
    await expect(pageB).toHaveURL(/\/trips\/[^/?]+\?confirmed=1/, { timeout: 30000 });
  } finally {
    await pageB.context().close();
  }
});
