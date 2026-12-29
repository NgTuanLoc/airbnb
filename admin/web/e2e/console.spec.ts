import { expect, test, type Page } from "@playwright/test";
import { PASSWORD } from "./sign-in.ts";

// The pages are pills in the header; on a phone they scroll sideways under it.
async function goTo(page: Page, name: string) {
  await page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("an operator signs in, looks around and signs out", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in/);
  await page.getByLabel("Password").fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText("That password isn't right.");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();

  // The loft, the one listed room, is taken tonight.
  await expect(page.getByRole("region", { name: "Rooms booked, by city" })).toContainText(
    "1 room has a light on tonight",
  );
  await expect(page.getByRole("figure", { name: /^Booking value/ })).toContainText("$48.2K");
  await expect(page.getByRole("region", { name: "Happening now" }).getByRole("listitem")).toHaveCount(8);

  await goTo(page, "Rooms");
  await page.getByRole("link", { name: "Ocean View Loft" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ocean View Loft" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Facts" })).toContainText("$240 a night");

  await goTo(page, "Bookings");
  await page
    .getByRole("navigation", { name: "Status" })
    .getByRole("link", { name: /^Confirmed/ })
    .click();
  await expect(page).toHaveURL(/status=confirmed/);
  const table = page.getByRole("table", { name: "Bookings" });
  await expect(table.getByText("Cancelled")).toHaveCount(0);
  await expect(table.getByText("Confirmed")).toHaveCount(1);

  await goTo(page, "Income");
  await page.getByRole("navigation", { name: "Range" }).getByRole("link", { name: "Last 12 months" }).click();
  await expect(page).toHaveURL(/range=12m/);
  const chart = page.getByRole("region", { name: "Gross bookings per month" });
  await expect(chart).toBeVisible();
  // Hovering a column reads it out over the chart.
  await chart.getByRole("group", { name: "Gross bookings per month" }).getByRole("button").first().hover();
  await expect(chart.getByText(/^[A-Z][a-z]{2} \d{4}: \$[\d,.]+[KM]? from \d+ bookings?$/)).toBeVisible();

  // The console is dark; light, once picked, holds after a reload.
  const html = page.locator("html");
  await expect(html).not.toHaveAttribute("data-theme", "light");
  const menu = page.getByRole("button", { name: /^Services, theme and sign out/ });
  await menu.click();
  await page.getByRole("group", { name: "Theme" }).getByRole("button", { name: "Light" }).click();
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");

  await menu.click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in/);
});
