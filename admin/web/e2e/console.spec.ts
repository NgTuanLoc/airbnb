import { expect, test } from "@playwright/test";
import { PASSWORD } from "./sign-in.ts";

// The side navigation is a drawer on a phone: open it first there.
async function goTo(page: import("@playwright/test").Page, name: string) {
  const menu = page.getByRole("button", { name: "Open the menu" });
  if (await menu.isVisible()) await menu.click();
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

  await expect(page.getByRole("figure", { name: "Gross bookings" })).toContainText("$48.2K");
  await expect(page.getByRole("region", { name: "Happening now" }).getByRole("listitem")).toHaveCount(8);

  await goTo(page, "Rooms");
  await page.getByRole("link", { name: "Ocean View Loft" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ocean View Loft" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Facts" })).toContainText("Lisbon, Portugal");

  await goTo(page, "Bookings");
  await page.getByRole("combobox", { name: "Status" }).selectOption("confirmed");
  await expect(page).toHaveURL(/status=confirmed/);
  const table = page.getByRole("table", { name: "Bookings" });
  await expect(table.getByText("Cancelled")).toHaveCount(0);
  await expect(table.getByText("Confirmed")).toHaveCount(1);

  await goTo(page, "Income");
  await page.getByRole("combobox", { name: "Range" }).selectOption("12m");
  await expect(page).toHaveURL(/range=12m/);
  const chart = page.getByRole("region", { name: "Gross bookings per month" });
  await expect(chart).toBeVisible();
  // Hovering a column reads it out over the chart.
  await chart.getByRole("group", { name: "Gross bookings per month" }).getByRole("button").first().hover();
  await expect(chart.getByText(/^[A-Z][a-z]{2} \d{4}: \$[\d,.]+[KM]? from \d+ bookings?$/)).toBeVisible();

  const menu = page.getByRole("button", { name: "Open the menu" });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in/);
});
