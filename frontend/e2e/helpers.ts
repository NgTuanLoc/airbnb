import { test as base, expect, type APIRequestContext, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";

// The suite runs against the Aspire stack (playwright.config.ts), so accounts, listings and bookings are real and stay
// in its database: each test signs up its own people and books only a place a fresh host listed (`listing`).

export { expect };

export const PASSWORD = "supersecret";

export const unique = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/** A new account, signed in on this request context (a page's `page.request` shares its cookies). Returns its email. */
export async function register(request: APIRequestContext): Promise<string> {
  const email = `e2e-${unique()}@example.com`;
  const res = await request.post("/api/auth/register", { data: { name: "E2E Tester", email, password: PASSWORD, confirmPassword: PASSWORD } });
  expect(res.status(), await res.text()).toBe(201);
  return email;
}

/** Signs a new account in on this page's browser and opens `next`. Returns its email. */
export async function signUp(page: Page, next: string): Promise<string> {
  const email = await register(page.request);
  await page.goto(next);
  await page.waitForLoadState("networkidle");
  return email;
}

/** Logs an existing account in through the form, which sends it on to `next`. */
export async function logIn(page: Page, email: string, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  // Typing before React hydrates lets the browser submit the bare <form> itself: a GET that drops ?next=.
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(next, { timeout: 30000 });
}

/** A place in Aspen the API accepts, listed by whoever's signed in on `request`. */
export async function createListing(request: APIRequestContext, title = `E2E cabin ${unique()}`): Promise<{ id: string; title: string }> {
  const res = await request.post("/api/host/listings", {
    data: {
      title,
      description: "A bright cabin with a deck, a fireplace and a view of the water.",
      propertyType: "Entire cabin",
      category: "Cabins",
      cityId: "aspen",
      maxGuests: 4,
      bedrooms: 2,
      beds: 2,
      baths: 1,
      amenities: ["Wifi"],
      photos: ["https://images.unsplash.com/photo-1449158743715-0a90ebb6d2d8?w=800&q=80"],
      pricePerNight: 150,
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  return { id: (await res.json()).data.id, title };
}

export async function unlist(request: APIRequestContext, id: string) {
  const res = await request.patch(`/api/host/listings/${id}/status`, { data: { status: "unlisted" } });
  expect(res.status(), await res.text()).toBe(200);
}

// What the suite's browsers leave out: the announcements stream stays open, so no page would reach networkidle (a 204
// makes EventSource give up), and the analytics tracker (Umami's script.js) would count the suite's pages as visits.
async function quiet(context: BrowserContext) {
  await context.route("**/api/notifications/stream", (route) => route.fulfill({ status: 204 }));
  await context.route("**/script.js", (route) => route.abort());
}

/** A page in a browser of its own: a second person. */
export async function newPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  await quiet(context);
  return context.newPage();
}

export const test = base.extend<{ listing: { id: string; title: string } }>({
  // `provide`, not Playwright's usual `use`, which ESLint takes for the React hook.
  context: async ({ context }, provide) => {
    await quiet(context);
    await provide(context);
  },
  // A fresh host's listed place, unlisted again afterwards (out of search, kept for its bookings).
  listing: async ({ playwright, baseURL }, provide) => {
    const host = await playwright.request.newContext({ baseURL });
    await register(host);
    const listing = await createListing(host);
    await provide(listing);
    await unlist(host, listing.id);
    await host.dispose();
  },
});

/** A local YYYY-MM-DD `days` from today. */
export function isoDaysAhead(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Presses Tab until `target` has focus, so a test can drive the page by keyboard only. */
export async function tabTo(page: Page, target: Locator, maxPresses = 120) {
  for (let i = 0; i < maxPresses; i++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error(`Tab never reached ${target}`);
}

/** Fills the booking page's card form with a test card (4242… succeeds) and submits it. */
export async function payWithTestCard(page: Page, number = "4242 4242 4242 4242") {
  await page.getByLabel("Card number").fill(number);
  await page.getByLabel("Expiry (MM/YY)").fill("12/30");
  await page.getByLabel("CVC").fill("123");
  await page.getByRole("button", { name: "Confirm and pay" }).click();
}
