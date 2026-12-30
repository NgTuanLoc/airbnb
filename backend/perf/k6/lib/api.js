// What every k6 test here shares: the API's address, the k6 users' sign-in, checked and named requests, the seeded
// catalog to browse, and the thresholds that give the report its rows.
import http from "k6/http";
import { check, fail } from "k6";

export const API = __ENV.API_URL;
const PASSWORD = __ENV.K6_USER_PASSWORD;
const JSON_HEADERS = { "Content-Type": "application/json" };
const SETUP = { tags: { name: "setup" } };

export function requireEnv(...names) {
  const missing = ["API_URL", "K6_USER_PASSWORD", ...names].filter((name) => !__ENV[name]);
  if (missing.length) fail(`${missing.join(", ")} must be set (the AppHost sets them)`);
}

// Signs a k6 user in, registering it on the first run against this database. Once per user per run, in setup():
// signing in per iteration would trip the per-email login throttle. Every k6 user has the k6-user-password parameter.
export function signIn(email, name) {
  const credentials = JSON.stringify({ email, password: PASSWORD });
  let res = http.post(`${API}/api/auth/login`, credentials, {
    ...SETUP,
    headers: JSON_HEADERS,
    responseCallback: http.expectedStatuses(200, 401),
  });
  if (res.status === 401) {
    res = http.post(`${API}/api/auth/register`, JSON.stringify({ name, email, password: PASSWORD }), {
      ...SETUP,
      headers: JSON_HEADERS,
    });
  }
  if (res.status !== 200 && res.status !== 201) fail(`${email} couldn't sign in: ${res.status} ${res.body}`);
  return { token: res.json("data.token"), user: res.json("data.user") };
}

// A request's params: named for the report (its `name` tag), signed in with `token`, and failed (http_req_failed)
// unless it answers one of the `expect` statuses.
export const params = (name, token, expect = 200) => ({
  headers: token ? { ...JSON_HEADERS, Authorization: `Bearer ${token}` } : JSON_HEADERS,
  tags: { name },
  responseCallback: http.expectedStatuses(...[expect].flat()),
});

// One request, named for the report and checked: the check carries the name, so the report shows which endpoint
// answered wrong.
export function call(method, name, path, { body, token, expect = 200 } = {}) {
  const statuses = [expect].flat();
  const res = http.request(
    method,
    `${API}${path}`,
    body === undefined ? null : JSON.stringify(body),
    params(name, token, statuses),
  );
  check(res, { [`${name} answers ${statuses.join(" or ")}`]: (r) => statuses.includes(r.status) });
  return res;
}

// What the journeys browse, read once in setup(): the seeded catalog only (listing ids `l<digits>`), so the load never
// touches what people created, plus the filter values search takes.
export function catalog() {
  const read = (path) => http.get(`${API}${path}`, SETUP).json("data") ?? [];
  const listings = read("/api/listings?limit=100").filter((l) => /^l\d+$/.test(l.id));
  if (!listings.length) fail("GET /api/listings returned no seeded listings: is the database seeded?");
  const experiences = read("/api/experiences?limit=100");
  const services = read("/api/services?limit=100");
  return {
    listings: listings.map((l) => ({ id: l.id, hostId: l.hostId, title: l.title, maxGuests: l.maxGuests, minNights: l.minNights })),
    cities: [...new Set(listings.map((l) => l.location.city))],
    categories: [...new Set(listings.map((l) => l.category))],
    experiences: experiences.map((e) => e.id),
    experienceCategories: [...new Set(experiences.map((e) => e.category))],
    services: services.map((s) => s.id),
    serviceCategories: [...new Set(services.map((s) => s.serviceCategory))],
  };
}

export const pick = (items) => items[Math.floor(Math.random() * items.length)]; // NOSONAR: picks test data, not a secret
export const chance = (probability) => Math.random() < probability; // NOSONAR: test data, not a secret
export const between = (min, max) => min + Math.floor(Math.random() * (max - min + 1)); // NOSONAR: test data, not a secret

const DAY = 86_400_000;
const isoDate = (ms) => new Date(ms).toISOString().slice(0, 10);

// A stay of up to `maxNights` nights the listing takes (never fewer than its minimum).
export const nightsFor = (listing, maxNights) => between(listing.minNights, Math.max(listing.minNights, maxNights));

// A stay of `nights` nights starting between `fromDays` and `toDays` days from today (UTC).
export function stay(fromDays, toDays, nights) {
  const checkIn = Date.now() + between(fromDays, toDays) * DAY;
  return { checkIn: isoDate(checkIn), checkOut: isoDate(checkIn + nights * DAY) };
}

// A p95 and a failure-rate threshold per value of a tag: k6's summary breaks a metric down by tag only where a threshold
// names it, so these are also what gives the report a row per endpoint (`name`), scenario or time window.
export const perTag = (tag, values, p95, failed = "rate<0.01") =>
  Object.fromEntries(
    values.flatMap((value) => [
      [`http_req_duration{${tag}:${value}}`, [`p(95)<${p95}`]],
      [`http_req_failed{${tag}:${value}}`, [failed]],
    ]),
  );
