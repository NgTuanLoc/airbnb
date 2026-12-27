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

test("bookings search and filter by status through the URL", async () => {
  const api = stubBookings();
  const { router, user } = renderApp("/bookings");
  await screen.findAllByRole("link", { name: "Ocean View Loft" });

  await user.type(screen.getByRole("searchbox", { name: "Search bookings" }), "cabin");

  await vi.waitFor(() => expect(router.state.location.search).toEqual({ search: "cabin" }));
  expect(bookingCalls(api.calls).at(-1)?.searchParams.get("search")).toBe("cabin");
  await vi.waitFor(() => expect(screen.queryByRole("link", { name: "Ocean View Loft" })).toBeNull());

  await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "confirmed");

  await vi.waitFor(() => expect(router.state.location.search).toEqual({ search: "cabin", status: "confirmed" }));
  expect(bookingCalls(api.calls).at(-1)?.searchParams.get("status")).toBe("confirmed");
  expect(await screen.findByText("No bookings match.")).toBeInTheDocument();
});

test("the table shows guest, room, stay, guests, total, status and when it was booked", async () => {
  stubBookings();
  renderApp("/bookings");

  const guest = (await screen.findAllByRole("link", { name: "Maria Silva" })).find(
    (link) => link.getAttribute("href") === "/bookings/bk_1",
  ) as HTMLElement;
  const row = guest.closest("tr") as HTMLElement;
  expect(within(row).getByRole("link", { name: "Ocean View Loft" })).toHaveAttribute("href", "/rooms/l1");
  expect(row).toHaveTextContent(/10.13 Jan 2027/);
  for (const text of ["$812.00", "Confirmed", "27 Dec 2026"]) expect(row).toHaveTextContent(text);
  expect(
    within(row)
      .getAllByRole("cell")
      .map((cell) => cell.textContent),
  ).toContain("2");
});
