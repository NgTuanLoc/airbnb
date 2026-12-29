import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { accounts, bookings, entries, listings, NOW } from "../test/fixtures";
import { listAnswer } from "../test/lists";
import { renderApp } from "../test/render";
import { sessionRoute, stubApi } from "../test/stub-api";

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

function stubAccount() {
  return stubApi({
    "/api/session": sessionRoute(204, true),
    "/api/services": [],
    "/api/admin/accounts": listAnswer(accounts),
    "/api/admin/listings": listAnswer(listings),
    "/api/admin/bookings": listAnswer(bookings),
    "/api/audit/entries": (url: URL) =>
      Response.json(entries.filter((entry) => entry.actorId === url.searchParams.get("actorId"))),
  });
}

const paramsOf = (calls: URL[], path: string) => calls.find((url) => url.pathname === path)?.searchParams;

test("an account shows its bookings as a guest, rooms as a host and activity", async () => {
  const api = stubAccount();
  renderApp("/accounts/usr_tom");

  expect(await screen.findByRole("heading", { level: 1, name: "Tom Ito" })).toBeInTheDocument();
  const about = screen.getByRole("region", { name: "Account" });
  for (const text of ["tom@example.com", "21 Dec 2026", "Password, GitHub"]) expect(about).toHaveTextContent(text);
  expect(within(about).getByText("TI")).toHaveAttribute("aria-hidden", "true");

  const rooms = screen.getByRole("region", { name: "Rooms as a host" });
  expect(await within(rooms).findByRole("link", { name: "Ocean View Loft" })).toHaveAttribute("href", "/rooms/l1");
  expect(within(rooms).getByRole("link", { name: "Cozy cabin in the pines" })).toBeInTheDocument();
  expect(paramsOf(api.calls, "/api/admin/listings")?.get("hostId")).toBe("usr_tom");

  const stays = screen.getByRole("region", { name: "Bookings as a guest" });
  expect(await within(stays).findByText("No bookings as a guest.")).toBeInTheDocument();
  expect(paramsOf(api.calls, "/api/admin/bookings")?.get("guestId")).toBe("usr_tom");

  const activity = screen.getByRole("region", { name: "Activity" });
  expect(await within(activity).findByText(/edited/)).toBeInTheDocument();
  expect(paramsOf(api.calls, "/api/audit/entries")?.get("actorId")).toBe("usr_tom");
});

test("a guest's bookings list the room and the stay", async () => {
  stubAccount();
  renderApp("/accounts/usr_maria");

  const stays = await screen.findByRole("region", { name: "Bookings as a guest" });
  const room = (await within(stays).findAllByRole("link", { name: "Ocean View Loft" }))[0];
  expect(room.closest("tr")).toHaveTextContent(/10.13 Jan 2027/);
  expect(
    await within(screen.getByRole("region", { name: "Rooms as a host" })).findByText("No rooms as a host."),
  ).toBeInTheDocument();
});
