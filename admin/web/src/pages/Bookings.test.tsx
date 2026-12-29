import { screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { bookings } from "../test/fixtures";
import { listAnswer } from "../test/lists";
import { renderApp } from "../test/render";
import { sessionRoute, stubApi } from "../test/stub-api";

function stubBookings() {
  return stubApi({
    "/api/session": sessionRoute(204, true),
    "/api/services": [],
    "/api/admin/bookings": listAnswer(bookings, { text: "listingTitle" }),
  });
}

const bookingCalls = (calls: URL[]) => calls.filter((url) => url.pathname === "/api/admin/bookings");
// The list's own reads, not the pills' counts.
const lastList = (calls: URL[]) =>
  bookingCalls(calls)
    .filter((url) => url.searchParams.get("limit") !== "1")
    .at(-1)?.searchParams;
const pills = () => within(screen.getByRole("navigation", { name: "Status" })).getAllByRole("link");

test("status pills count the bookings of each status that match the search", async () => {
  const api = stubBookings();
  const { user } = renderApp("/bookings");

  await vi.waitFor(() =>
    expect(pills().map((pill) => pill.textContent)).toEqual([
      "All 3",
      "Pending 0",
      "Confirmed 1",
      "Declined 1",
      "Cancelled 1",
    ]),
  );
  const counted = bookingCalls(api.calls).filter((url) => url.searchParams.get("limit") === "1");
  expect(counted.map((url) => url.searchParams.get("status"))).toEqual(
    expect.arrayContaining([null, "pending", "confirmed", "declined", "cancelled"]),
  );

  await user.type(screen.getByRole("searchbox", { name: "Search bookings" }), "cabin");

  await vi.waitFor(() =>
    expect(pills().map((pill) => pill.textContent)).toEqual([
      "All 1",
      "Pending 0",
      "Confirmed 0",
      "Declined 0",
      "Cancelled 1",
    ]),
  );
});

test("bookings search and filter by status through the URL", async () => {
  const api = stubBookings();
  const { router, user } = renderApp("/bookings");
  await screen.findAllByRole("link", { name: "Ocean View Loft" });
  expect(pills()[0]).toHaveAttribute("aria-current", "page");

  await user.type(screen.getByRole("searchbox", { name: "Search bookings" }), "cabin");

  await vi.waitFor(() => expect(router.state.location.search).toEqual({ search: "cabin" }));
  await vi.waitFor(() => expect(lastList(api.calls)?.get("search")).toBe("cabin"));
  await vi.waitFor(() => expect(screen.queryByRole("link", { name: "Ocean View Loft" })).toBeNull());

  const statuses = screen.getByRole("navigation", { name: "Status" });
  await user.click(within(statuses).getByRole("link", { name: /^Confirmed/ }));

  await vi.waitFor(() => expect(router.state.location.search).toEqual({ search: "cabin", status: "confirmed" }));
  expect(within(statuses).getByRole("link", { name: /^Confirmed/ })).toHaveAttribute("aria-current", "page");
  await vi.waitFor(() => expect(lastList(api.calls)?.get("status")).toBe("confirmed"));
  expect(await screen.findByText("No bookings match.")).toBeInTheDocument();
});

test("the table shows the guest with their party and nights, room, stay, total, status and when it was booked", async () => {
  stubBookings();
  renderApp("/bookings");

  const guest = (await screen.findAllByRole("link", { name: "Maria Silva" })).find(
    (link) => link.getAttribute("href") === "/bookings/bk_1",
  ) as HTMLElement;
  const row = guest.closest("tr") as HTMLElement;
  expect(within(row).getByRole("rowheader")).toHaveTextContent("2 guests, 3 nights");
  expect(within(row).getByRole("link", { name: "Ocean View Loft" })).toHaveAttribute("href", "/rooms/l1");
  expect(row).toHaveTextContent(/10.13 Jan 2027/);
  for (const text of ["$812.00", "Confirmed", "27 Dec 2026"]) expect(row).toHaveTextContent(text);
});
