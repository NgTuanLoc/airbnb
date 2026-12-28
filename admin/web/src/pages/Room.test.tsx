import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { bookings, entries, freshRoom, income, listings, NOW } from "../test/fixtures";
import { listAnswer } from "../test/lists";
import { renderApp } from "../test/render";
import { sessionRoute, stubApi } from "../test/stub-api";

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

function stubRoom(rooms = listings) {
  return stubApi({
    "/api/session": sessionRoute(204, true),
    "/api/services": [],
    "/api/admin/listings": listAnswer(rooms),
    "/api/admin/bookings": listAnswer(bookings),
    "/api/admin/accounts": {
      success: true,
      data: [],
      meta: { total: 0, page: 1, limit: 100 },
    },
    "/api/admin/income": income.current,
    "/api/audit/entries": (url: URL) =>
      Response.json(entries.filter((entry) => entry.subjectId === url.searchParams.get("subjectId"))),
  });
}

const callsTo = (calls: URL[], path: string) => calls.filter((url) => url.pathname === path);

test("a room shows its facts, income for 90 days, bookings, history and its page on the site", async () => {
  const api = stubRoom();
  renderApp("/rooms/l1");

  expect(await screen.findByRole("heading", { level: 1, name: "Ocean View Loft" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Open on the site" })).toHaveAttribute("href", "http://site.test/rooms/l1");
  expect(callsTo(api.calls, "/api/admin/listings")[0].searchParams.get("ids")).toBe("l1");

  expect(screen.getByRole("heading", { level: 1, name: "Ocean View Loft" }).nextElementSibling).toHaveTextContent(
    "Lisbon, Portugal",
  );
  const facts = screen.getByRole("region", { name: "Facts" });
  for (const text of ["Listed", "$240 a night", "4.9 (128 reviews)"]) expect(facts).toHaveTextContent(text);
  expect(within(facts).getByRole("link", { name: "The host's account" })).toHaveAttribute("href", "/accounts/usr_tom");
  const about = screen.getByRole("region", { name: "What guests read" });
  const fact = (term: string) => within(about).getByText(term).nextElementSibling;
  expect(fact("Guests")).toHaveTextContent("4");
  expect(fact("Type")).toHaveTextContent("Loft");

  const room = await screen.findByRole("region", {
    name: "Income, last 90 days",
  });
  expect(await within(room).findByRole("figure", { name: "Booking value" })).toHaveTextContent("$48.2K");
  const incomeCall = callsTo(api.calls, "/api/admin/income")[0].searchParams;
  expect(incomeCall.get("listingId")).toBe("l1");
  expect(incomeCall.get("interval")).toBe("week");

  const booked = screen.getByRole("region", { name: "Bookings" });
  const guests = await within(booked).findAllByRole("link", {
    name: "Maria Silva",
  });
  const booking = guests.find((link) => link.getAttribute("href") === "/bookings/bk_1") as HTMLElement;
  expect(booking.closest("tr")).toHaveTextContent(/10.13 Jan 2027/);
  expect(booking.closest("tr")).toHaveTextContent("$812.00");
  expect(within(booked).queryByText("Cozy cabin in the pines")).toBeNull();
  expect(callsTo(api.calls, "/api/admin/bookings")[0].searchParams.get("listingId")).toBe("l1");

  const history = screen.getByRole("region", { name: "History" });
  expect(await within(history).findByText(/edited/)).toBeInTheDocument();
  const historyCall = callsTo(api.calls, "/api/audit/entries")[0].searchParams;
  expect([historyCall.get("subjectType"), historyCall.get("subjectId")]).toEqual(["listing", "l1"]);
});

test("a room's thumbnails switch the photo", async () => {
  stubRoom();
  const { user } = renderApp("/rooms/l1");

  const pictures = await screen.findByRole("region", { name: "Pictures" });
  expect(within(pictures).getByRole("img", { name: "Ocean View Loft, photo 1 of 2" })).toHaveAttribute(
    "src",
    "https://images.example/l1-1.jpg",
  );
  expect(within(pictures).getByRole("button", { name: "Photo 1 of 2" })).toHaveAttribute("aria-pressed", "true");

  await user.click(within(pictures).getByRole("button", { name: "Photo 2 of 2" }));

  expect(within(pictures).getByRole("img", { name: "Ocean View Loft, photo 2 of 2" })).toHaveAttribute(
    "src",
    "https://images.example/l1-2.jpg",
  );
  expect(within(pictures).getByRole("button", { name: "Photo 2 of 2" })).toHaveAttribute("aria-pressed", "true");
  expect(within(pictures).getByRole("button", { name: "Photo 1 of 2" })).toHaveAttribute("aria-pressed", "false");
});

test("a room without photos, reviews or a description reads as new and shows no empty pictures", async () => {
  stubRoom({ ...listings, data: [freshRoom] });
  renderApp("/rooms/l3");

  expect(await screen.findByRole("heading", { level: 1, name: "Garden studio" })).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Pictures" })).toBeNull();
  expect(screen.getByRole("heading", { name: "What guests read" })).toBeInTheDocument();
  const facts = screen.getByRole("region", { name: "Facts" });
  expect(within(facts).getByText("Rating").nextElementSibling).toHaveTextContent(/^New$/);
  expect(document.body).not.toHaveTextContent("NaN");
});

test("a room that doesn't exist says so", async () => {
  stubRoom();
  renderApp("/rooms/nope");

  expect(
    await screen.findByRole("heading", {
      level: 1,
      name: "This room doesn't exist",
    }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Back to rooms" })).toHaveAttribute("href", "/rooms");
});
