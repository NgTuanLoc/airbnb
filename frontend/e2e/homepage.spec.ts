import { expect, test, unique } from "./helpers";

test("homepage shows the search bar, property cards, and city grid", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Search" })).toBeVisible();
  // at least one property card heading is rendered from /api/listings
  await expect(page.getByRole("heading", { level: 3 }).first()).toBeVisible();
  // By role: while the page streams in, React keeps a hidden second copy for a moment, which getByText would also match.
  await expect(page.getByRole("heading", { name: "Inspiration for future getaways" })).toBeVisible();
});

test("category filter updates the grid", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Cabins" })).toBeVisible();
  await page.getByRole("button", { name: "Cabins" }).click();
  // grid still renders cards after filtering
  await expect(page.getByRole("heading", { level: 3 }).first()).toBeVisible();
});

test("scrolling to the end of the places loads more, with no button to press", async ({ page }) => {
  await page.goto("/");
  const places = page.getByRole("article");
  await expect(places).toHaveCount(24);
  await expect(page.getByRole("button", { name: "Show more" })).toHaveCount(0);

  await places.last().scrollIntoViewIfNeeded();

  // A row of placeholders shows while the next places load, then they take its place.
  await expect(page.getByTestId("property-skeleton").first()).toBeVisible();
  await expect.poll(() => places.count()).toBeGreaterThan(24);
  await expect(page.getByTestId("property-skeleton")).toHaveCount(0);
});

test("the open account menu sits above the sticky search bar", async ({ page }) => {
  // Signs up through the form.
  await page.goto(`/register?next=${encodeURIComponent("/")}`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Name").fill("Menu Tester");
  await page.getByLabel("Email").fill(`menu-${unique()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("supersecret");
  await page.getByLabel("Confirm password").fill("supersecret");
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL("/", { timeout: 30000 });
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Account menu" }).click();

  // Playwright refuses to click an element that another one covers, so this fails if the search bar is on top.
  await page.getByRole("link", { name: "Trips" }).click();
  await expect(page).toHaveURL(/\/trips$/, { timeout: 30000 });
});
