import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { accounts, bookings, daily, entries, income, listings, NOW } from "../test/fixtures";
import { renderApp } from "../test/render";
import { sessionRoute, stubApi } from "../test/stub-api";

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

// The last 30 days by default (UTC in tests) and the 30 before them.
const THIRTY_DAYS_FROM = "2026-11-28T00:00:00.000Z";

// The audit service's daily counts between the request's dates, as it answers them.
function dailyBetween(url: URL) {
  const from = url.searchParams.get("from")?.slice(0, 10) ?? "";
  const to = url.searchParams.get("to")?.slice(0, 10) ?? "";
  return daily.filter((row) => row.date >= from && row.date < to);
}

function stubOverview() {
  return stubApi({
    "/api/session": sessionRoute(204, true),
    "/api/services": [],
    "/api/admin/income": (url: URL) =>
      Response.json(url.searchParams.get("from") === THIRTY_DAYS_FROM ? income.current : income.previous),
    "/api/audit/entries/daily": (url: URL) => Response.json(dailyBetween(url)),
    "/api/audit/entries": (url: URL) => Response.json(entries.slice(0, Number(url.searchParams.get("limit")))),
    "/api/admin/accounts": accounts,
    "/api/admin/listings": listings,
    "/api/admin/bookings": bookings,
  });
}

const tile = (name: string) => screen.getByRole("figure", { name });
const cellsOf = (row: Element | undefined) => [...(row?.children ?? [])].map((cell) => cell.textContent);

test("the overview's KPIs: gross, platform fees, confirmed, new accounts, each with its change", async () => {
  stubOverview();
  renderApp("/");

  await vi.waitFor(() => expect(tile("New accounts")).toHaveTextContent("112Down 8% vs prior 30 days"));
  expect(tile("Gross bookings")).toHaveTextContent("$48.2KUp 20% vs prior 30 days");
  expect(tile("Platform fees")).toHaveTextContent("$5,785Up 15%");
  expect(tile("Confirmed bookings")).toHaveTextContent("37Up 23%");
  expect(screen.queryByRole("figure", { name: "Host earnings" })).not.toBeInTheDocument();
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
  expect(calls.find((url) => url.pathname === "/api/audit/entries")?.searchParams.get("limit")).toBe("8");
});

test("the activity chart's table lists each day's bookings, accounts and rooms", async () => {
  stubOverview();
  const { user } = renderApp("/");

  // The panel stands in, titled, while the counts load; then the chart's panel takes its place.
  const activityPanel = () => screen.getByRole("region", { name: "Activity per day" });
  await user.click(await vi.waitFor(() => within(activityPanel()).getByRole("button", { name: "View as table" })));

  const panel = activityPanel();
  const rows = within(within(panel).getByRole("table", { name: "Activity per day" })).getAllByRole("row");
  expect(rows).toHaveLength(31);
  expect(cellsOf(rows[0])).toEqual(["Day", "Bookings", "Accounts", "Rooms"]);
  expect(cellsOf(rows.at(-1))).toEqual(["27 Dec", "4", "19", "3"]);
});
