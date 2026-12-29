import { readFileSync } from "node:fs";
import { createServer } from "node:http";

// The API's admin endpoints and the audit service, answered from the SPA's test fixtures, for the end-to-end run: the
// console's real backend forwards to this on port 5399 (both upstreams' address), with any key.
const fixtures = new URL("../src/test/fixtures/", import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(`${name}.json`, fixtures), "utf8"));
const [listings, bookings, accounts, entries, daily, income, stays] = [
  "listings",
  "bookings",
  "accounts",
  "entries",
  "daily",
  "income",
  "stays",
].map(read);

// A list envelope's items that match the request's filters, on one page.
function list(envelope, params, searched) {
  const search = params.get("search")?.toLowerCase();
  const ids = params.get("ids")?.split(",");
  const data = envelope.data.filter(
    (item) =>
      (!search || searched.some((field) => String(item[field]).toLowerCase().includes(search))) &&
      (!params.get("status") || item.status === params.get("status")) &&
      (!ids || ids.includes(item.id)) &&
      ["listingId", "guestId", "hostId", "checkIn"].every((key) => !params.get(key) || item[key] === params.get(key)),
  );
  return { ...envelope, data, meta: { total: data.length, page: Number(params.get("page") ?? 1), limit: 50 } };
}

function entriesFor(params) {
  const limit = Number(params.get("limit") ?? 50);
  const before = params.get("before");
  return entries
    .filter(
      (entry) =>
        ["subjectType", "subjectId", "actorId"].every((key) => !params.get(key) || entry[key] === params.get(key)) &&
        (!before || entry.occurredAt < before),
    )
    .slice(0, limit);
}

// The fixture's days by date; the range is read in UTC, close enough for counts.
function dailyFor(params) {
  const [from, to] = ["from", "to"].map((key) => params.get(key).slice(0, 10));
  return daily.filter((row) => row.date >= from && row.date < to);
}

// A calendar day from today (UTC): -1 is yesterday.
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

// Stays around today, so the night lights windows and the next 30 nights have some booked: the loft from yesterday to
// the day after tomorrow, the cabin for a week from three days on. A stay counts if any of its nights is in the range.
function staysFor(params) {
  const around = [
    { listingId: "l1", checkIn: day(-1), checkOut: day(2) },
    { listingId: "l2", checkIn: day(3), checkOut: day(10) },
  ];
  const [from, to] = ["from", "to"].map((key) => params.get(key));
  return { ...stays, data: around.filter((stay) => stay.checkIn < to && stay.checkOut > from) };
}

const routes = {
  "/health": () => "Healthy",
  "/api/admin/listings": (params) => list(listings, params, ["title"]),
  "/api/admin/bookings": (params) => list(bookings, params, ["guestName", "listingTitle"]),
  "/api/admin/accounts": (params) => list(accounts, params, ["name", "email"]),
  "/api/admin/stays": staysFor,
  // The range that ends after now is the current one; any other, the one before.
  "/api/admin/income": (params) => (Date.parse(params.get("to")) > Date.now() ? income.current : income.previous),
  "/entries": entriesFor,
  "/entries/daily": dailyFor,
};

createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  const route = routes[url.pathname];
  if (!route) {
    response.writeHead(404).end();
    return;
  }
  const body = route(url.searchParams);
  const isText = typeof body === "string";
  response.writeHead(200, { "content-type": isText ? "text/plain" : "application/json" });
  response.end(isText ? body : JSON.stringify(body));
}).listen(5399);
