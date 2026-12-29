import { act, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { accounts, bookings, daily, entries, listings, NOW } from "../test/fixtures";
import { renderApp } from "../test/render";
import { sessionRoute, stubApi } from "../test/stub-api";

type Entry = (typeof entries)[number];

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

// The console, signed in, with the audit trail answering `answer` for each page of entries.
function stubConsole(answer: (url: URL) => readonly Entry[]) {
  return stubApi({
    "/api/session": sessionRoute(204, true),
    "/api/services": [],
    "/api/audit/entries": (url: URL) => Response.json(answer(url)),
    "/api/audit/entries/daily": (url: URL) => Response.json(dailyBetween(url)),
    "/api/admin/accounts": accounts,
    "/api/admin/listings": listings,
    "/api/admin/bookings": bookings,
  });
}

const entryCalls = (calls: URL[]) => calls.filter((url) => url.pathname === "/api/audit/entries");
const cellsOf = (row: Element | undefined) => [...(row?.children ?? [])].map((cell) => cell.textContent);

// The audit service's daily counts between the request's dates, as it answers them.
function dailyBetween(url: URL) {
  const from = url.searchParams.get("from")?.slice(0, 10) ?? "";
  const to = url.searchParams.get("to")?.slice(0, 10) ?? "";
  return daily.filter((row) => row.date >= from && row.date < to);
}

test("the feed shows sentences with links, grouped by day", async () => {
  stubConsole(() => entries);
  renderApp("/activity");

  const today = await screen.findByRole("region", { name: "Today" });
  expect(today).toHaveTextContent("Maria Silva requested Ocean View Loft for 3 nights, $812");
  expect(today).toHaveTextContent("11:52");
  expect(within(today).getAllByRole("link", { name: "Maria Silva" })[0]).toHaveAttribute("href", "/accounts/usr_maria");
  expect(within(today).getAllByRole("link", { name: "Ocean View Loft" })[0]).toHaveAttribute("href", "/rooms/l1");
  expect(within(today).getByRole("link", { name: "The booking" })).toHaveAttribute("href", "/bookings/bk_1");
  expect(screen.getByRole("region", { name: "Yesterday" })).toHaveTextContent(
    "A booking was released: the card was refused",
  );
  expect(screen.getByRole("region", { name: "Monday, 21 December" })).toHaveTextContent("Tom Ito connected GitHub");
});

test("a tab filters by subject type", async () => {
  const api = stubConsole((url) =>
    url.searchParams.get("subjectType") === "listing" ? entries.filter((e) => e.subjectType === "listing") : entries,
  );
  const { router, user } = renderApp("/activity");
  await screen.findByRole("region", { name: "Today" });

  const rooms = within(screen.getByRole("navigation", { name: "Categories" })).getByRole("link", { name: "Rooms" });
  await user.click(rooms);

  await vi.waitFor(() => expect(entryCalls(api.calls).at(-1)?.searchParams.get("subjectType")).toBe("listing"));
  expect(router.state.location.search).toEqual({ category: "rooms" });
  expect(rooms).toHaveAttribute("aria-current", "page");
  await vi.waitFor(() => expect(screen.getByRole("region", { name: "Today" })).not.toHaveTextContent("Maria Silva"));
});

test("Load older pages back from the oldest entry and pauses live", async () => {
  const page = Array.from({ length: 50 }, (_, i) => ({
    ...entries[2],
    id: `019b5f6e-0000-7000-8000-${String(100 + i).padStart(12, "0")}`,
    occurredAt: new Date(NOW.getTime() - (i + 1) * 60_000).toISOString(),
  }));
  const api = stubConsole((url) => (url.searchParams.has("before") ? entries.slice(6) : page));
  const { user } = renderApp("/activity");

  await user.click(await screen.findByRole("button", { name: "Load older" }));

  await vi.waitFor(() => expect(entryCalls(api.calls)).toHaveLength(2));
  expect(entryCalls(api.calls)[1].searchParams.get("before")).toBe(page.at(-1)?.occurredAt);
  expect(await screen.findByRole("region", { name: "Yesterday" })).toBeInTheDocument();
  await act(() => vi.advanceTimersByTimeAsync(15_000));
  expect(entryCalls(api.calls)).toHaveLength(2);
});

test("an entry new since the last poll is marked new", async () => {
  let answer: readonly Entry[] = entries.slice(1);
  stubConsole(() => answer);
  renderApp("/activity");
  await screen.findByRole("region", { name: "Today" });
  expect(document.querySelector("[data-new]")).toBeNull();

  answer = entries;
  await act(() => vi.advanceTimersByTimeAsync(5_000));

  await vi.waitFor(() => expect(document.querySelectorAll("[data-new]")).toHaveLength(1));
  expect(document.querySelector("[data-new]")).toHaveTextContent("The booking for Ocean View Loft was confirmed");
});

test("the activity chart's table lists each of the last 30 days' bookings, accounts and rooms", async () => {
  stubConsole(() => entries);
  const { user } = renderApp("/activity");

  // A loading panel stands in for the chart's until the counts come.
  const panel = () => screen.getByRole("region", { name: "Activity per day" });
  await user.click(await vi.waitFor(() => within(panel()).getByRole("button", { name: "View as table" })));

  const rows = within(within(panel()).getByRole("table", { name: "Activity per day" })).getAllByRole("row");
  expect(rows).toHaveLength(31);
  expect(cellsOf(rows[0])).toEqual(["Day", "Bookings", "Accounts", "Rooms"]);
  expect(cellsOf(rows.at(-1))).toEqual(["27 Dec", "4", "19", "3"]);
});
