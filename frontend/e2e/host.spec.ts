import type { Page } from "@playwright/test";
import { expect, newPage, payWithTestCard, signUp, test, unique, unlist } from "./helpers";

/** Lists a place through the host form as the signed-in host; returns its id. */
async function publishListing(page: Page, title: string): Promise<string> {
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Property type").selectOption("Entire cabin");
  await page.getByLabel("Category").selectOption("Cabins");
  await page.getByLabel("Description").fill("A bright cabin with a deck, a fireplace and a lake view.");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("City").selectOption("aspen");
  await page.getByLabel("Address").fill("Castle Creek Road, Aspen");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("checkbox", { name: "Wifi" }).check();
  await page.getByRole("button", { name: "Photo 1", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Check-in instructions").fill("The lockbox is by the door.");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Price per night").fill("150");
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Your listing is live")).toBeVisible({ timeout: 30000 });
  return new URL(page.url()).searchParams.get("created") ?? "";
}

test("a host lists a place, a guest books it, and the host sees the reservation", async ({ page: host, browser }) => {
  const title = `E2E cabin ${unique()}`;
  const hostAccount = await signUp(host, "/host/listings/new");
  const id = await publishListing(host, title);
  const guest = await newPage(browser);
  try {
    const { email: guestEmail } = await signUp(guest, "/s/Aspen");
    await guest.getByRole("link", { name: new RegExp(title) }).first().click();
    await expect(guest.getByRole("heading", { level: 1, name: title })).toBeVisible({ timeout: 30000 });

    await guest.getByRole("button", { name: "Next month" }).click();
    const days = guest.locator("#reserve [data-calendar-day]:not(:disabled)");
    await days.nth(2).click();
    await days.nth(3).click();
    await guest.getByRole("link", { name: /^reserve$/i }).click();
    await expect(guest.getByRole("heading", { level: 1, name: "Confirm and pay" })).toBeVisible({ timeout: 30000 });
    await payWithTestCard(guest);
    await expect(guest.getByText("You're going to Aspen!")).toBeVisible({ timeout: 30000 });

    await host.goto("/host/reservations");
    const reservationRow = host.getByRole("listitem").filter({ hasText: title });
    await expect(reservationRow).toBeVisible({ timeout: 30000 });
    await expect(reservationRow).toContainText(guestEmail);
  } finally {
    await unlist(host.request, hostAccount, id);
    await guest.context().close();
  }
});

test("unlisting hides a listing from search and relisting brings it back", async ({ page: host }) => {
  const title = `E2E hideaway ${unique()}`;
  const hostAccount = await signUp(host, "/host/listings/new");
  const id = await publishListing(host, title);
  try {
    await host.getByRole("button", { name: "Unlist" }).click();
    await expect(host.getByText("Unlisted")).toBeVisible({ timeout: 30000 });
    await host.goto("/s/Aspen");
    await expect(host.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 30000 });
    await expect(host.getByRole("link", { name: new RegExp(title) })).toHaveCount(0);

    await host.goto("/host/listings");
    await host.getByRole("button", { name: "Relist" }).click();
    await expect(host.getByText("Listed", { exact: true })).toBeVisible({ timeout: 30000 });
    await host.goto("/s/Aspen");
    await expect(host.getByRole("link", { name: new RegExp(title) }).first()).toBeVisible({ timeout: 30000 });
  } finally {
    await unlist(host.request, hostAccount, id);
  }
});
