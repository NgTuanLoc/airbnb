// @vitest-environment node
import { refresh } from "next/cache";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { book, cancelBooking } from "./actions";
import type { BookingRequest } from "./schemas";
import { hostListingInputSchema } from "@/lib/host/schemas";
import { validInput } from "@/lib/host/test-fixtures";
import { getRepositories } from "@/lib/repositories";
import { listings } from "@/lib/test/fixtures/listings";
import { cookieJar, signIn } from "@/lib/test/next-headers";

vi.mock("next/headers", () => import("@/lib/test/next-headers"));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const DAY = 86_400_000;
const daysFromToday = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
// l1 in the fixtures; each test books its own far-apart dates, since bookings are shared across users.
const l1 = listings.find((l) => l.id === "l1")!;
const card = (number = "4242424242424242") => ({ number, expMonth: 12, expYear: 2030, cvc: "123" });
const stay = (from: number, to: number, more: Partial<BookingRequest> = {}): BookingRequest =>
  ({ listingId: "l1", checkIn: daysFromToday(from), checkOut: daysFromToday(to), adults: 1, children: 0, card: card(), ...more });
const refused = (error: string) => ({ ok: false, error });
const hostListing = () => getRepositories().hostListings.create(`u-host-${crypto.randomUUID()}@example.com`, hostListingInputSchema.parse(validInput));

beforeEach(() => {
  cookieJar.clear();
  vi.mocked(refresh).mockClear();
});

describe("book", () => {
  beforeEach(() => void signIn());

  test("needs a session", async () => {
    cookieJar.clear();
    expect(await book(stay(90, 91))).toEqual(refused("Log in to continue"));
  });

  test("answers the trip's id and status: it's confirmed once the card is charged", async () => {
    const result = await book(stay(100, 103, { adults: 2 }));
    expect(result).toEqual({ ok: true, data: { id: expect.any(String), status: "confirmed" } });
  });

  test("passes the stay and the card on, and nothing else (the API checks the listing and prices it)", async () => {
    const create = vi.spyOn(getRepositories().bookings, "create");

    await book({ ...stay(330, 332), total: 1 } as BookingRequest);

    expect(create.mock.calls[0][1]).toEqual({ listingId: "l1", checkIn: daysFromToday(330), checkOut: daysFromToday(332), guests: { adults: 1, children: 0 } });
    expect(create.mock.calls[0][2]).toEqual(card());
    create.mockRestore();
  });

  test.each([
    [stay(-5, 2), "Check-in can't be in the past"],
    [stay(120, 120), "Check-out must be after check-in"],
    [stay(120, 151), "Stays can be at most 30 nights"],
    [stay(120, 121, { adults: 0 }), "At least 1 adult is required"],
  ])("refuses %o before the API", async (request, message) => {
    expect(await book(request)).toEqual(refused(message));
  });

  test("passes the API's refusals on: too many guests, an unknown listing", async () => {
    expect(await book(stay(130, 131, { adults: l1.maxGuests, children: 1 }))).toEqual(refused(`This place allows at most ${l1.maxGuests} guests`));
    expect(await book(stay(140, 141, { listingId: "l999" }))).toEqual(refused("Listing 'l999' was not found"));
  });

  test("dates someone just booked are refused", async () => {
    await book(stay(200, 205));
    expect(await book(stay(203, 207))).toEqual(refused("Those dates were just booked. Pick different dates."));
  });

  test("refuses your own listing and an unlisted one, and books a listed host listing", async () => {
    const own = await getRepositories().hostListings.create("u-owner@example.com", hostListingInputSchema.parse(validInput));
    signIn("owner@example.com");
    expect(await book(stay(300, 302, { listingId: own.id }))).toEqual(refused("You can't book your own listing"));

    signIn();
    const unlisted = await hostListing();
    await getRepositories().hostListings.setStatus(unlisted.hostId, unlisted.id, "unlisted");
    expect(await book(stay(310, 312, { listingId: unlisted.id }))).toEqual(refused("This place isn't taking bookings right now"));
    expect((await book(stay(320, 322, { listingId: (await hostListing()).id }))).ok).toBe(true);
  });

  describe("payment", () => {
    test("a card is required", async () => {
      expect(await book(stay(300, 301, { card: undefined }))).toEqual(refused("Check your card details"));
    });

    test.each([
      ["4000000000000002", "Your card was declined"],
      ["4000000000009995", "Your card has insufficient funds"],
      ["4242424242424241", "Check your card details"],
    ])("card %s is refused: %s", async (number, message) => {
      expect(await book(stay(310, 311, { card: card(number) }))).toEqual(refused(message));
    });

    test("an unanswered payment leaves the trip pending", async () => {
      expect(await book(stay(320, 321, { card: card("4000000000000077") }))).toEqual({ ok: true, data: { id: expect.any(String), status: "pending" } });
    });
  });
});

describe("cancelBooking", () => {
  async function bookedFor(email: string, from: number, to: number) {
    const guest = signIn(email);
    // A place of its own, so no other test's dates get in the way.
    const booking = await getRepositories().bookings.create(guest, { listingId: (await hostListing()).id, checkIn: daysFromToday(from), checkOut: daysFromToday(to), guests: { adults: 1, children: 0 } });
    if (booking === "unavailable" || "paymentError" in booking || "refused" in booking) throw new Error("unexpected");
    return booking;
  }

  test("needs a session", async () => {
    expect(await cancelBooking("bk_1")).toEqual(refused("Log in to continue"));
  });

  test("an unknown booking, or an id that isn't one, is not found", async () => {
    signIn();
    const cancel = vi.spyOn(getRepositories().bookings, "cancel");

    expect(await cancelBooking("nope")).toEqual(refused("Booking not found"));
    expect(await cancelBooking("..")).toEqual(refused("Booking not found"));
    expect(cancel).toHaveBeenCalledTimes(1);
    cancel.mockRestore();
  });

  test("a trip that has started can't be cancelled", async () => {
    const booking = await bookedFor(`guest-${crypto.randomUUID()}@example.com`, 0, 2);
    expect(await cancelBooking(booking.id)).toEqual(refused("This trip has already started"));
  });

  test("cancels, refreshes the page and answers the listing, whose calendar changed", async () => {
    const email = `guest-${crypto.randomUUID()}@example.com`;
    const booking = await bookedFor(email, 60, 62);

    expect(await cancelBooking(booking.id)).toEqual({ ok: true, data: { listingId: booking.listingId } });
    expect(refresh).toHaveBeenCalledOnce();
    expect((await getRepositories().bookings.findById(`u-${email}`, booking.id))?.status).toBe("cancelled");
  });
});
