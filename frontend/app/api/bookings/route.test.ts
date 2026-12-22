// @vitest-environment node
import { describe, expect, test, vi } from "vitest";
import { POST } from "./route";
import { jsonRequest, sessionCookieHeader } from "@/lib/auth/test-helpers";
import { calculatePriceBreakdown } from "@/lib/test/fakes/pricing";
import { listings } from "@/lib/test/fixtures/listings";
import { getRepositories } from "@/lib/repositories";
import { validInput } from "@/lib/host/test-fixtures";
import { hostListingInputSchema } from "@/lib/host/schemas";

const url = "http://localhost/api/bookings";
const DAY = 86_400_000;
const daysFromToday = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
// l1 in the mock data; each test books its own far-apart dates, since bookings are shared across users.
const l1 = listings.find((l) => l.id === "l1")!;
const card = (number = "4242424242424242") => ({ number, expMonth: 12, expYear: 2030, cvc: "123" });

function book(body: Record<string, unknown>, ...rest: (string | undefined)[]) {
  const cookie = rest.length > 0 ? rest[0] : sessionCookieHeader();
  return POST(jsonRequest(url, "POST", { card: card(), ...body }, cookie));
}

describe("POST /api/bookings", () => {
  test("needs a session", async () => {
    expect((await book({}, undefined)).status).toBe(401);
  });

  test("computes the price on the server and ignores a client total", async () => {
    const res = await book({ listingId: "l1", checkIn: daysFromToday(100), checkOut: daysFromToday(103), adults: 2, children: 0, total: 1 });

    expect(res.status).toBe(201);
    const booking = (await res.json()).data;
    expect(booking).toMatchObject({ listingId: "l1", status: "confirmed", guests: { adults: 2, children: 0 } });
    expect(booking.priceBreakdown).toEqual(calculatePriceBreakdown(l1.pricePerNight, 3));
  });

  test.each([
    [{ checkIn: daysFromToday(-5), checkOut: daysFromToday(2) }, "Check-in can't be in the past"],
    [{ checkIn: daysFromToday(120), checkOut: daysFromToday(120) }, "Check-out must be after check-in"],
    [{ checkIn: daysFromToday(120), checkOut: daysFromToday(151) }, "Stays can be at most 30 nights"],
    [{ checkIn: daysFromToday(120), checkOut: daysFromToday(121), adults: 0 }, "At least 1 adult is required"],
  ])("rejects %o with 400", async (override, message) => {
    const res = await book({ listingId: "l1", adults: 1, ...override });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe(message);
  });

  test("rejects more guests than the listing allows", async () => {
    const res = await book({ listingId: "l1", checkIn: daysFromToday(130), checkOut: daysFromToday(131), adults: l1.maxGuests, children: 1 });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe(`This place allows at most ${l1.maxGuests} guests`);
  });

  test("an unknown listing is 404", async () => {
    const res = await book({ listingId: "l999", checkIn: daysFromToday(140), checkOut: daysFromToday(141), adults: 1 });
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Listing 'l999' was not found");
  });

  test("overlapping dates get 409", async () => {
    await book({ listingId: "l1", checkIn: daysFromToday(200), checkOut: daysFromToday(205), adults: 1 });

    const res = await book({ listingId: "l1", checkIn: daysFromToday(203), checkOut: daysFromToday(207), adults: 1 });

    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("Those dates were just booked. Pick different dates.");
  });

  test("refuses to book your own listing", async () => {
    const email = `host-${crypto.randomUUID()}@example.com`;
    const listing = await getRepositories().hostListings.create(`u-${email}`, hostListingInputSchema.parse(validInput));

    const res = await book(
      { listingId: listing.id, checkIn: daysFromToday(300), checkOut: daysFromToday(302), adults: 1 },
      sessionCookieHeader(email),
    );

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("You can't book your own listing");
  });

  test("refuses to book an unlisted listing", async () => {
    const host = `u-host-${crypto.randomUUID()}@example.com`;
    const listing = await getRepositories().hostListings.create(host, hostListingInputSchema.parse(validInput));
    await getRepositories().hostListings.setStatus(host, listing.id, "unlisted");

    const res = await book({ listingId: listing.id, checkIn: daysFromToday(310), checkOut: daysFromToday(312), adults: 1 });

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("This place isn't taking bookings right now");
  });

  test("guests can book a listed host listing", async () => {
    const listing = await getRepositories().hostListings.create(`u-host-${crypto.randomUUID()}@example.com`, hostListingInputSchema.parse(validInput));
    const res = await book({ listingId: listing.id, checkIn: daysFromToday(320), checkOut: daysFromToday(322), adults: 1 });
    expect(res.status).toBe(201);
  });

  test("passes the stay and the card on: the API checks the listing and prices it", async () => {
    const create = vi.spyOn(getRepositories().bookings, "create");

    await book({ listingId: "l1", checkIn: daysFromToday(330), checkOut: daysFromToday(332), adults: 1, total: 1 });

    expect(create.mock.calls[0][1]).toEqual({ listingId: "l1", checkIn: daysFromToday(330), checkOut: daysFromToday(332), guests: { adults: 1, children: 0 } });
    expect(create.mock.calls[0][2]).toEqual(card());
    create.mockRestore();
  });

  test("answers the API's refusal with its status and message", async () => {
    const create = vi.spyOn(getRepositories().bookings, "create").mockResolvedValueOnce({ refused: { status: 400, error: "This place allows at most 2 guests" } });

    const res = await book({ listingId: "l1", checkIn: daysFromToday(340), checkOut: daysFromToday(341), adults: 1 });

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("This place allows at most 2 guests");
    create.mockRestore();
  });

  describe("payment", () => {
    test("a card is required", async () => {
      const res = await book({ listingId: "l1", checkIn: daysFromToday(300), checkOut: daysFromToday(301), adults: 1, card: undefined });
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe("Check your card details");
    });

    test.each([
      ["4000000000000002", 402, "Your card was declined"],
      ["4000000000009995", 402, "Your card has insufficient funds"],
      ["4242424242424241", 400, "Check your card details"],
    ])("card %s is refused with %i", async (number, status, message) => {
      const res = await book({ listingId: "l1", checkIn: daysFromToday(310), checkOut: daysFromToday(311), adults: 1, card: card(number) });
      expect(res.status).toBe(status);
      expect((await res.json()).error).toBe(message);
    });

    test("an unanswered payment is 202 with a pending booking", async () => {
      const res = await book({ listingId: "l1", checkIn: daysFromToday(320), checkOut: daysFromToday(321), adults: 1, card: card("4000000000000077") });
      expect(res.status).toBe(202);
      expect((await res.json()).data.status).toBe("pending");
    });
  });
});
