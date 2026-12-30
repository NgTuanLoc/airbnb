import { test as base, expect, type APIRequestContext, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";

// The suite runs against the Aspire stack (playwright.config.ts), so accounts, listings and bookings are real and stay
// in its database: each test signs up its own people and books only a place a fresh host listed (`listing`).

// The API, where the suite makes accounts and the places it lists (the app makes its changes through Server Actions,
// which only its pages call): its http launch profile under `aspire run`; the AppHost smoke test passes its own.
const API = process.env.E2E_API_URL ?? "http://localhost:5283";

export { expect };

export const PASSWORD = "supersecret";

export const unique = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/** An account: its email, and the API token its browser keeps in the `session` cookie. */
export interface Account {
  email: string;
  token: string;
}

/** A new account, made at the API. */
export async function register(request: APIRequestContext): Promise<Account> {
  const email = `e2e-${unique()}@example.com`;
  const res = await request.post(`${API}/api/auth/register`, { data: { name: "E2E Tester", email, password: PASSWORD } });
  expect(res.status(), await res.text()).toBe(201);
  return { email, token: (await res.json()).data.token };
}

/** Signs `account` in on this page's browser, as logging in would. */
export async function signIn(page: Page, account: Account) {
  const url = base.info().project.use.baseURL ?? "";
  await page.context().addCookies([{ name: "session", value: account.token, url, httpOnly: true, sameSite: "Lax" }]);
}

/** Signs a new account in on this page's browser and opens `next`. */
export async function signUp(page: Page, next: string): Promise<Account> {
  const account = await register(page.request);
  await signIn(page, account);
  await page.goto(next);
  await page.waitForLoadState("networkidle");
  return account;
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

const bearer = (account: Account) => ({ Authorization: `Bearer ${account.token}` });

/** A place in Aspen the API accepts, listed by `host`. */
export async function createListing(request: APIRequestContext, host: Account, title = `E2E cabin ${unique()}`): Promise<{ id: string; title: string }> {
  const res = await request.post(`${API}/api/host/listings`, {
    headers: bearer(host),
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
      photoRooms: ["Exterior"],
      pricePerNight: 150,
      address: "Castle Creek Road, Aspen",
      neighborhood: "",
      checkInFrom: 15,
      checkInUntil: null,
      checkOutBy: 11,
      smokingAllowed: false,
      eventsAllowed: false,
      quietHoursFrom: null,
      quietHoursUntil: null,
      checkInInstructions: "",
      minNights: 1,
      weeklyDiscount: 0,
      monthlyDiscount: 0,
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  return { id: (await res.json()).data.id, title };
}

export async function unlist(request: APIRequestContext, host: Account, id: string) {
  const res = await request.patch(`${API}/api/host/listings/${id}/status`, { headers: bearer(host), data: { status: "unlisted" } });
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
  listing: async ({ playwright }, provide) => {
    const api = await playwright.request.newContext();
    const host = await register(api);
    const listing = await createListing(api, host);
    await provide(listing);
    await unlist(api, host, listing.id);
    await api.dispose();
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
