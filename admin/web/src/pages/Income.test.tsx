import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { income, listings, NOW } from "../test/fixtures";
import { listAnswer } from "../test/lists";
import { renderApp } from "../test/render";
import { sessionRoute, stubApi } from "../test/stub-api";

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

// The last 30 days by default (to Monday's midnight, UTC in tests) and the 30 before them.
const THIRTY_DAYS_FROM = "2026-11-28T00:00:00.000Z";

function stubIncome(answer: (url: URL) => unknown) {
  return stubApi({
    "/api/session": sessionRoute(204, true),
    "/api/services": [],
    "/api/admin/income": (url: URL) => Response.json(answer(url)),
    "/api/admin/listings": listAnswer(listings),
  });
}

const byRange = (url: URL) => (url.searchParams.get("from") === THIRTY_DAYS_FROM ? income.current : income.previous);
const incomeCalls = (calls: URL[]) => calls.filter((url) => url.pathname === "/api/admin/income");
const tile = (name: string) => screen.getByRole("figure", { name });
const summary = (range = "last 30 days") => screen.getByRole("region", { name: `Gross bookings, ${range}` });
// The split bar's parts, as wide as their amounts.
const bar = () =>
  [...summary().querySelectorAll<HTMLElement>("[style*='flex-grow']")].map((part) => part.style.flexGrow);
const parts = () =>
  within(summary())
    .getAllByRole("listitem")
    .map((part) => part.textContent);

test("the summary card shows the gross, split into host earnings and platform fees, with their changes", async () => {
  const { calls } = stubIncome(byRange);
  renderApp("/income");

  await vi.waitFor(() => expect(summary()).toHaveTextContent("20% more than the 30 days before"));
  expect(summary()).toHaveTextContent("$48,210");
  expect(bar()).toEqual(["42424.8", "5785.2"]);
  expect(parts()).toEqual([
    "Host earnings, $42,42521% more than the 30 days before",
    "Platform fees, $5,78515% more than the 30 days before",
  ]);
  const first = incomeCalls(calls)[0];
  expect(Object.fromEntries(first?.searchParams ?? [])).toEqual({
    from: THIRTY_DAYS_FROM,
    to: "2026-12-28T00:00:00.000Z",
    timeZone: "UTC",
    interval: "day",
  });
});

test("the figures beneath compare bookings, nights and the average booking with the range before", async () => {
  stubIncome(byRange);
  renderApp("/income");

  await vi.waitFor(() => expect(tile("Average booking")).toHaveTextContent("3% less than the 30 days before"));
  expect(tile("Confirmed bookings")).toHaveTextContent("3723% more than the 30 days before");
  expect(tile("Nights")).toHaveTextContent("1416% less than the 30 days before");
  expect(tile("Average booking")).toHaveTextContent("$1,303");
});

test("top rooms show their photos and open their rooms", async () => {
  const { calls } = stubIncome(byRange);
  renderApp("/income");

  const top = await screen.findByRole("region", { name: "Top rooms by gross" });
  const loft = within(top).getAllByRole("listitem")[0] as HTMLElement;
  expect(within(loft).getByRole("link", { name: "Ocean View Loft" })).toHaveAttribute("href", "/rooms/l1");
  expect(loft).toHaveTextContent("8 bookings, 29 nights");
  expect(loft).toHaveTextContent("$12.2K");
  await vi.waitFor(() => expect(loft.querySelector("img")).toHaveAttribute("src", "https://images.example/l1-1.jpg"));
  const photos = calls.find((url) => url.pathname === "/api/admin/listings");
  expect(photos?.searchParams.get("ids")).toBe("l1,l7,l2,l4,l9");
});

test("an empty range shows zeros and no NaN", async () => {
  const empty = {
    ...income.current,
    data: {
      totals: { grossBookings: 0, serviceFees: 0, confirmedBookings: 0, nights: 0, cancelledBookings: 0 },
      series: income.current.data.series.map((bucket) => ({
        ...bucket,
        grossBookings: 0,
        serviceFees: 0,
        confirmedBookings: 0,
      })),
      topListings: [],
    },
  };
  stubIncome(() => empty);
  renderApp("/income");

  await vi.waitFor(() => expect(summary()).toHaveTextContent("$0The same as the 30 days before"));
  expect(bar()).toEqual([]);
  expect(parts()).toEqual([
    "Host earnings, $0The same as the 30 days before",
    "Platform fees, $0The same as the 30 days before",
  ]);
  expect(tile("Confirmed bookings")).toHaveTextContent("0The same as the 30 days before");
  expect(tile("Average booking")).toHaveTextContent("—");
  expect(screen.getByRole("region", { name: "Top rooms by gross" })).toHaveTextContent(
    "No confirmed bookings in this range",
  );
  expect(document.body.textContent).not.toMatch(/NaN|Infinity|undefined/);
});

test("the chart reads out the latest day, then the day in focus", async () => {
  stubIncome(byRange);
  const { user } = renderApp("/income");

  const panel = await screen.findByRole("region", { name: "Gross bookings per day" });
  expect(within(panel).getByText("27 Dec: $812 from 1 booking")).toBeInTheDocument();
  await user.click(within(panel).getByRole("button", { name: "27 Dec: $812 from 1 booking" }));
  await user.keyboard("{ArrowLeft}{ArrowLeft}{ArrowLeft}");

  expect(within(panel).getByRole("button", { name: "24 Dec: $4,150 from 3 bookings" })).toHaveFocus();
  expect(within(panel).getByText("24 Dec: $4,150 from 3 bookings")).toBeInTheDocument();
});

test("the table view shows the chart's numbers", async () => {
  stubIncome(byRange);
  const { user } = renderApp("/income");

  const panel = await screen.findByRole("region", { name: "Gross bookings per day" });
  await user.click(within(panel).getByRole("button", { name: "View as table" }));

  expect(within(panel).getByRole("button", { name: "View as chart" })).toBeInTheDocument();
  const rows = within(within(panel).getByRole("table", { name: "Gross bookings per day" })).getAllByRole("row");
  expect(rows).toHaveLength(31);
  expect([...(rows[0]?.children ?? [])].map((cell) => cell.textContent)).toEqual([
    "Day",
    "Host earnings",
    "Platform fees",
    "Gross bookings",
  ]);
  const christmasEve = rows.find((row) => row.firstElementChild?.textContent === "24 Dec");
  expect([...(christmasEve?.children ?? [])].map((cell) => cell.textContent)).toEqual([
    "24 Dec",
    "$3,652.00",
    "$498.00",
    "$4,150.00",
  ]);
});

test("the range pills choose the range, and 90 days asks for weekly buckets", async () => {
  const { calls } = stubIncome(byRange);
  const { router, user } = renderApp("/income");
  const ranges = await screen.findByRole("navigation", { name: "Range" });
  await screen.findByRole("figure", { name: "Nights" });
  expect(within(ranges).getByRole("link", { name: "Last 30 days" })).toHaveAttribute("aria-current", "page");

  await user.click(within(ranges).getByRole("link", { name: "Last 90 days" }));

  await vi.waitFor(() => expect(router.state.location.search).toEqual({ range: "90d" }));
  expect(within(ranges).getByRole("link", { name: "Last 90 days" })).toHaveAttribute("aria-current", "page");
  const ninetyDays = incomeCalls(calls).filter((url) => url.searchParams.get("from") === "2026-09-29T00:00:00.000Z");
  expect(ninetyDays.map((url) => url.searchParams.get("interval"))).toEqual(["week"]);
  expect(await screen.findByRole("region", { name: "Gross bookings per week" })).toBeInTheDocument();
  expect(summary("last 90 days")).toBeInTheDocument();
});
