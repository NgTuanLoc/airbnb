import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { accounts, bookings, entries, income, listings, NOW, stays } from "../test/fixtures";
import { renderApp } from "../test/render";
import { sessionRoute, stubApi } from "../test/stub-api";

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

// Both rooms listed: Ocean View Loft in Lisbon, with a stay from the 26th to the 29th, and the cabin in Asheville.
const LISTED = { ...listings, data: listings.data.map((room) => ({ ...room, status: "listed" })) };
// Maria arrives at Ocean View Loft today, for 3 nights.
const ARRIVING = {
  ...bookings,
  data: [{ ...bookings.data[0], checkIn: "2026-12-27", checkOut: "2026-12-30" }],
  meta: { total: 1, page: 1, limit: 6 },
};
// The year by month: each month a thousand dollars and a booking more than the one before.
const YEAR = {
  ...income.current,
  data: {
    ...income.current.data,
    series: Array.from({ length: 12 }, (_, i) => ({
      start: `2026-${String(i + 1).padStart(2, "0")}-01`,
      grossBookings: 1000 * (i + 1),
      serviceFees: 120 * (i + 1),
      confirmedBookings: i + 1,
    })),
  },
};

// December so far (from the 1st, UTC in tests), the same days of November, and the year by month.
function incomeFor(url: URL) {
  const from = url.searchParams.get("from");
  if (from === "2026-12-01T00:00:00.000Z") return income.current;
  if (from === "2026-11-01T00:00:00.000Z") return income.previous;
  return YEAR;
}

function stubOverview(answers: Record<string, unknown> = {}) {
  return stubApi({
    "/api/session": sessionRoute(204, true),
    "/api/services": [],
    "/api/admin/income": (url: URL) => Response.json(incomeFor(url)),
    "/api/audit/entries": (url: URL) => Response.json(entries.slice(0, Number(url.searchParams.get("limit")))),
    "/api/admin/accounts": accounts,
    "/api/admin/listings": (url: URL) => Response.json(url.searchParams.get("status") === "listed" ? LISTED : listings),
    "/api/admin/bookings": (url: URL) => Response.json(url.searchParams.has("checkIn") ? ARRIVING : bookings),
    "/api/admin/stays": stays,
    ...answers,
  });
}

const callsTo = (calls: URL[], path: string) => calls.filter((url) => url.pathname === path);
// A section by its heading, looked up again each time: a loading panel stands in for it until its answer comes.
const region = (name: string) => screen.getByRole("region", { name });
const hero = () => screen.findByRole("region", { name: "Rooms booked, by city" });

test("the night hero counts the rooms with a light on tonight, and a city's under the pointer", async () => {
  stubOverview();
  const { user } = renderApp("/");

  const night = await hero();
  expect(await within(night).findByRole("heading", { name: "1 room has a light on tonight" })).toBeInTheDocument();
  expect(night).toHaveTextContent("That is 50% of 2 listed rooms.");
  expect(within(night).getByRole("button", { name: "Asheville, 0% booked, 0 of 1 room" })).toBeInTheDocument();
  await user.hover(within(night).getByRole("button", { name: "Lisbon, 100% booked, 1 of 1 room" }));

  expect(night).toHaveTextContent("Lisbon: 1 of 1 room occupied, 0 free.");
});

test("seven nights count the nights booked in the week ahead", async () => {
  const { calls } = stubOverview();
  const { user } = renderApp("/");

  const night = await hero();
  await user.click(within(night).getByRole("button", { name: "7 nights" }));

  expect(await within(night).findByRole("heading", { name: "2 nights are booked this week" })).toBeInTheDocument();
  expect(night).toHaveTextContent("That is 14% of the 14 nights on offer up to 2 January.");
  expect(within(night).getByRole("button", { name: "7 nights" })).toHaveAttribute("aria-pressed", "true");
  const spans = callsTo(calls, "/api/admin/stays").map((url) => [
    url.searchParams.get("from"),
    url.searchParams.get("to"),
  ]);
  expect(spans).toContainEqual(["2026-12-27", "2027-01-03"]);
});

test("the month so far against the same days of the month before", async () => {
  stubOverview();
  renderApp("/");

  const month = await screen.findByRole("region", { name: "December so far" });
  const figure = (name: string) => within(month).getByRole("figure", { name });
  await vi.waitFor(() => expect(figure("Booking value, 1–27 Dec")).toHaveTextContent("$48.2K20% more than 1–27 Nov"));
  expect(figure("Cancelled bookings")).toHaveTextContent("7.5%Up from 3.2%");
});

test("happening now shows the 8 newest entries and links to all activity", async () => {
  const { calls } = stubOverview();
  renderApp("/");

  const happening = await screen.findByRole("region", { name: "Happening now" });
  await vi.waitFor(() => expect(within(happening).getAllByRole("listitem")).toHaveLength(8));
  expect(within(happening).getAllByRole("listitem")[0]).toHaveTextContent(
    "The booking for Ocean View Loft was confirmed",
  );
  expect(within(happening).getByRole("link", { name: "View all activity" })).toHaveAttribute("href", "/activity");
  expect(callsTo(calls, "/api/audit/entries")[0]?.searchParams.get("limit")).toBe("8");
});

test("booking value by month reads out this month so far", async () => {
  const { calls } = stubOverview();
  renderApp("/");

  await vi.waitFor(() =>
    expect(within(region("Booking value")).getByText("Dec 2026 so far: $12K from 12 bookings")).toBeInTheDocument(),
  );
  const year = callsTo(calls, "/api/admin/income").find(
    (url) => url.searchParams.get("from") === "2026-01-01T00:00:00.000Z",
  );
  expect(year?.searchParams.get("interval")).toBe("month");
});

test("arriving today lists today's confirmed check-ins", async () => {
  const { calls } = stubOverview();
  renderApp("/");

  const row = await vi.waitFor(() => within(region("Arriving today")).getByRole("row", { name: /Maria Silva/ }));
  for (const text of ["2 guests, 3 nights", "Ocean View Loft", "Lisbon", "$812"]) expect(row).toHaveTextContent(text);
  const asked = callsTo(calls, "/api/admin/bookings").find((url) => url.searchParams.has("checkIn"));
  expect(asked?.searchParams.get("checkIn")).toBe("2026-12-27");
  expect(asked?.searchParams.get("status")).toBe("confirmed");
});

test("the fullest rooms of the next 30 nights show their nights booked", async () => {
  stubOverview();
  renderApp("/");

  const rooms = await vi.waitFor(() => within(region("Fullest next 30 nights")).getAllByRole("listitem"));
  expect(rooms).toHaveLength(1);
  expect(rooms[0]).toHaveTextContent("Lisbon, 2 of 30 nights booked");
  expect(within(rooms[0]).getByRole("link", { name: "Ocean View Loft" })).toHaveAttribute("href", "/rooms/l1");
});

// Nothing yet: no rooms listed, no stays, nobody arriving and no income, this month or before.
const nothing = <T extends { data: object }>(envelope: T, data: unknown) => ({ ...envelope, data });
const NO_INCOME = nothing(income.current, {
  ...income.current.data,
  totals: Object.fromEntries(Object.keys(income.current.data.totals).map((key) => [key, 0])),
  series: income.current.data.series.map((bucket) => ({
    ...bucket,
    grossBookings: 0,
    serviceFees: 0,
    confirmedBookings: 0,
  })),
  topListings: [],
});

test("with no rooms, stays, arrivals or income, each section says so", async () => {
  stubOverview({
    "/api/admin/listings": { ...nothing(listings, []), meta: { total: 0, page: 1, limit: 100 } },
    "/api/admin/stays": nothing(stays, []),
    "/api/admin/bookings": { ...nothing(bookings, []), meta: { total: 0, page: 1, limit: 6 } },
    "/api/admin/income": NO_INCOME,
  });
  renderApp("/");

  const lights = await hero();
  expect(await within(lights).findByRole("heading", { name: "No rooms are listed yet" })).toBeInTheDocument();
  await vi.waitFor(() => expect(region("Arriving today")).toHaveTextContent("Nobody arrives today."));
  await vi.waitFor(() =>
    expect(region("Fullest next 30 nights")).toHaveTextContent("No nights are booked in the next 30 days."),
  );
  const month = await screen.findByRole("region", { name: "December so far" });
  for (const figure of ["Average night", "Cancelled bookings"]) {
    expect(within(month).getByRole("figure", { name: figure })).toHaveTextContent("—");
  }
  expect(document.body).not.toHaveTextContent("NaN");
});
