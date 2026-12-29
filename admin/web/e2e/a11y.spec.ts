import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./sign-in.ts";

// Every page, signed out and in, dark (the default) and light: axe (WCAG 2 A and AA) finds nothing serious or
// critical. Each page's screenshot lands in test-results/screens/ to look at.
const PAGES = [
  ["overview", "/", "Overview"],
  ["activity", "/activity", "Activity"],
  ["rooms", "/rooms", "Rooms"],
  ["room", "/rooms/l1", "Ocean View Loft"],
  ["bookings", "/bookings", "Bookings"],
  ["booking", "/bookings/bk_1", "Maria Silva at Ocean View Loft"],
  ["income", "/income", "Income"],
  ["accounts", "/accounts", "Accounts"],
  ["account", "/accounts/usr_tom", "Tom Ito"],
] as const;

async function check(page: Page, name: string, project: string, theme: string) {
  // Charts and live feeds settle before the scan.
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `test-results/screens/${project}-${theme}-${name}.png`, fullPage: true });
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

for (const theme of ["dark", "light"] as const) {
  test.describe(`${theme} theme`, () => {
    if (theme === "light") {
      test.beforeEach(async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem("admin-theme", "light"));
      });
    }

    test("signing in", async ({ page }, info) => {
      await page.goto("/sign-in");
      await check(page, "sign-in", info.project.name, theme);
    });

    test("every page", async ({ page }, info) => {
      await signIn(page);
      for (const [name, path, heading] of PAGES) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
        await check(page, name, info.project.name, theme);
      }
    });
  });
}
