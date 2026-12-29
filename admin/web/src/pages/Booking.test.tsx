import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { bookings, entries, NOW } from "../test/fixtures";
import { listAnswer } from "../test/lists";
import { renderApp } from "../test/render";
import { sessionRoute, stubApi } from "../test/stub-api";

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

const empty = { success: true, data: [], meta: { total: 0, page: 1, limit: 100 } };

function stubBooking() {
  return stubApi({
    "/api/session": sessionRoute(204, true),
    "/api/services": [],
    "/api/admin/bookings": listAnswer(bookings),
    "/api/admin/accounts": empty,
    "/api/admin/listings": empty,
    "/api/audit/entries": (url: URL) =>
      Response.json(entries.filter((entry) => entry.subjectId === url.searchParams.get("subjectId"))),
  });
}

const steps = () => within(screen.getByRole("list", { name: "Steps" })).getAllByRole("listitem");

test("a booking shows where it stands, its price, guest, room and a timeline with trace ids", async () => {
  const api = stubBooking();
  renderApp("/bookings/bk_1");

  expect(await screen.findByRole("heading", { level: 1, name: "Maria Silva at Ocean View Loft" })).toBeInTheDocument();

  expect(steps().map((step) => step.textContent)).toEqual([
    "Booked 27 Dec 2026",
    "Confirmed",
    "Checks in 10 Jan 2027",
    "Checks out 13 Jan 2027",
  ]);
  expect(steps()[1]).toHaveAttribute("aria-current", "step");
  const price = screen.getByRole("region", { name: "Price" });
  for (const text of [
    "$240 for 3 nights",
    "$720.00",
    "Cleaning fee",
    "$40.00",
    "Service fee",
    "$52.00",
    "Total",
    "$812.00",
    "Host receives",
    "$760.00",
  ]) {
    expect(price).toHaveTextContent(text);
  }
  const guest = screen.getByRole("region", { name: "Guest" });
  expect(within(guest).getByRole("link", { name: "Maria Silva" })).toHaveAttribute("href", "/accounts/usr_maria");
  expect(guest).toHaveTextContent("maria@example.com");
  expect(guest).toHaveTextContent("2 adults");
  expect(
    within(screen.getByRole("region", { name: "Room" })).getByRole("link", { name: "Ocean View Loft" }),
  ).toHaveAttribute("href", "/rooms/l1");

  const timeline = screen.getByRole("region", { name: "Timeline" });
  expect(await within(timeline).findByText("9a8770c8220619ff499ba593eee4ba1b")).toBeInTheDocument();
  expect(within(timeline).getByText("4bf92f3577b34da6a3ce929d0e0e4736")).toBeInTheDocument();
  const call = api.calls.find((url) => url.pathname === "/api/audit/entries")?.searchParams;
  expect([call?.get("subjectType"), call?.get("subjectId")]).toEqual(["booking", "bk_1"]);
});

test("a cancelled booking ends at its cancellation and pays the host nothing", async () => {
  stubBooking();
  renderApp("/bookings/bk_2");

  expect(
    await screen.findByRole("heading", { level: 1, name: "Maria Silva at Cozy cabin in the pines" }),
  ).toBeInTheDocument();
  expect(steps().map((step) => step.textContent)).toEqual(["Booked 20 Dec 2026", "Cancelled 26 Dec 2026"]);
  expect(steps()[1]).toHaveAttribute("aria-current", "step");
  expect(screen.getByRole("region", { name: "Price" })).not.toHaveTextContent("Host receives");
});

test("a booking that doesn't exist says so", async () => {
  stubBooking();
  renderApp("/bookings/nope");

  expect(await screen.findByRole("heading", { level: 1, name: "This booking doesn't exist" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Back to bookings" })).toHaveAttribute("href", "/bookings");
});
