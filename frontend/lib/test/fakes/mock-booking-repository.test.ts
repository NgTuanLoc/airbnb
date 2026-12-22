import { describe, expect, test } from "vitest";
import { hostListingInputSchema } from "@/lib/host/schemas";
import { validInput } from "@/lib/host/test-fixtures";
import type { GuestRef, NewBooking } from "@/lib/repositories/booking-repository";
import { mockBookingRepository as repo } from "./mock-booking-repository";
import { mockHostListingRepository } from "./mock-host-listing-repository";
import { calculatePriceBreakdown } from "./pricing";

const newGuest = (): GuestRef => {
  const id = `u-${crypto.randomUUID()}`;
  return { id, name: "Guest", email: `${id}@example.com` };
};
const DAY = 86_400_000;
const daysFromToday = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

/** A listed place of its own (so no other test's dates get in the way): $180 a night, up to 4 guests. */
async function newListing(hostId = `u-host-${crypto.randomUUID()}`): Promise<string> {
  return (await mockHostListingRepository.create(hostId, hostListingInputSchema.parse(validInput))).id;
}

function stay(listingId: string, checkIn: string, checkOut: string, adults = 1): NewBooking {
  return { listingId, checkIn, checkOut, guests: { adults, children: 0 } };
}

async function book(guest: GuestRef, booking: NewBooking) {
  const created = await repo.create(guest, booking);
  if (created === "unavailable" || "paymentError" in created || "refused" in created) throw new Error("unexpected");
  return created;
}

describe("mockBookingRepository", () => {
  test("creates a confirmed booking only its guest and host can read", async () => {
    const guest = newGuest();
    const hostId = `u-${crypto.randomUUID()}`;
    const created = await book(guest, stay(await newListing(hostId), "2030-01-01", "2030-01-04"));

    expect(created).toMatchObject({ status: "confirmed", guestId: guest.id, guestEmail: guest.email, guestName: guest.name, hostId });
    expect(await repo.findById(guest.id, created.id)).toEqual(created);
    expect(await repo.findById(hostId, created.id)).toEqual(created);
    expect(await repo.findById(newGuest().id, created.id)).toBeNull();
    expect(await repo.listForUser(guest.id)).toEqual([created]);
  });

  test("rejects overlapping nights on the same listing, by any guest", async () => {
    const listing = await newListing();
    await repo.create(newGuest(), stay(listing, "2030-02-10", "2030-02-15"));

    expect(await repo.create(newGuest(), stay(listing, "2030-02-14", "2030-02-16"))).toBe("unavailable");
    expect(await repo.create(newGuest(), stay(listing, "2030-02-08", "2030-02-11"))).toBe("unavailable");
  });

  test("allows back-to-back stays and other listings on the same dates", async () => {
    const listing = await newListing();
    await repo.create(newGuest(), stay(listing, "2030-03-10", "2030-03-15"));

    expect(await repo.create(newGuest(), stay(listing, "2030-03-15", "2030-03-18"))).not.toBe("unavailable");
    expect(await repo.create(newGuest(), stay(listing, "2030-03-05", "2030-03-10"))).not.toBe("unavailable");
    expect(await repo.create(newGuest(), stay(await newListing(), "2030-03-10", "2030-03-15"))).not.toBe("unavailable");
  });

  test("a cancelled booking no longer blocks its nights", async () => {
    const listing = await newListing();
    const guest = newGuest();
    const first = await book(guest, stay(listing, daysFromToday(60), daysFromToday(63)));
    await repo.cancel(guest.id, first.id);

    expect(await repo.create(newGuest(), stay(listing, daysFromToday(60), daysFromToday(63)))).not.toBe("unavailable");
  });

  describe("cancel", () => {
    test("another user gets not-found", async () => {
      const guest = newGuest();
      const created = await book(guest, stay(await newListing(), daysFromToday(60), daysFromToday(62)));

      expect(await repo.cancel(newGuest().id, created.id)).toBe("not-found");
    });

    test("a check-in on or before today has started", async () => {
      const guest = newGuest();
      const created = await book(guest, stay(await newListing(), daysFromToday(0), daysFromToday(2)));

      expect(await repo.cancel(guest.id, created.id)).toBe("started");
    });

    test("cancels a future booking, and cancelling twice returns the cancelled booking", async () => {
      const guest = newGuest();
      const created = await book(guest, stay(await newListing(), daysFromToday(60), daysFromToday(62)));

      const cancelled = await repo.cancel(guest.id, created.id);
      expect(cancelled).toMatchObject({ id: created.id, status: "cancelled" });
      expect(await repo.cancel(guest.id, created.id)).toEqual(cancelled);
      expect(await repo.listForUser(guest.id)).toEqual([cancelled]);
    });
  });

  test("availability lists confirmed stays ending after today, by check-in", async () => {
    const listing = await newListing();
    const guest = newGuest();
    await book(newGuest(), stay(listing, daysFromToday(80), daysFromToday(82)));
    await book(newGuest(), stay(listing, daysFromToday(70), daysFromToday(72)));
    await book(newGuest(), stay(listing, daysFromToday(-5), daysFromToday(-3)));
    const cancelled = await book(guest, stay(listing, daysFromToday(90), daysFromToday(92)));
    await repo.cancel(guest.id, cancelled.id);

    expect(await repo.availability(listing)).toEqual([
      { checkIn: daysFromToday(70), checkOut: daysFromToday(72) },
      { checkIn: daysFromToday(80), checkOut: daysFromToday(82) },
    ]);
  });

  test("listForHost returns only the host's bookings, soonest first, with the guest's name and email", async () => {
    const hostId = `u-${crypto.randomUUID()}`;
    const early = newGuest();
    const late = newGuest();
    await book(late, stay(await newListing(hostId), "2031-05-10", "2031-05-12"));
    await book(early, stay(await newListing(hostId), "2031-04-01", "2031-04-03"));
    await book(newGuest(), stay(await newListing(), "2031-04-01", "2031-04-03"));

    const result = await repo.listForHost(hostId);

    expect(result.map((b) => [b.guestEmail, b.guestName, b.checkIn])).toEqual([
      [early.email, early.name, "2031-04-01"],
      [late.email, late.name, "2031-05-10"],
    ]);
  });

  test("prices the stay from the listing and names its host", async () => {
    const hostId = `u-host-${crypto.randomUUID()}`;
    const created = await book(newGuest(), stay(await newListing(hostId), "2030-04-01", "2030-04-03"));
    expect(created).toMatchObject({ hostId, priceBreakdown: calculatePriceBreakdown(180, 2) });
  });

  test("refuses like the API: an unknown listing, too many guests, an unlisted place, your own place", async () => {
    const hostId = `u-host-${crypto.randomUUID()}`;
    const listing = await newListing(hostId);

    expect(await repo.create(newGuest(), stay("l-nope", "2030-05-01", "2030-05-02"))).toEqual({ refused: { status: 404, error: "Listing 'l-nope' was not found" } });
    expect(await repo.create(newGuest(), stay(listing, "2030-05-01", "2030-05-02", 5))).toEqual({ refused: { status: 400, error: "This place allows at most 4 guests" } });
    expect(await repo.create({ id: hostId, name: "Host", email: "host@example.com" }, stay(listing, "2030-05-01", "2030-05-02"))).toEqual({ refused: { status: 400, error: "You can't book your own listing" } });
    await mockHostListingRepository.setStatus(hostId, listing, "unlisted");
    expect(await repo.create(newGuest(), stay(listing, "2030-05-01", "2030-05-02"))).toEqual({ refused: { status: 400, error: "This place isn't taking bookings right now" } });
  });

  test("quotes a stay as it would book it: priced, and unavailable once its nights are taken", async () => {
    const listing = await newListing();

    expect(await repo.quote(stay(listing, "2030-06-01", "2030-06-04"))).toEqual({
      listingId: listing, title: "Sunny cabin by the lake", checkIn: "2030-06-01", checkOut: "2030-06-04", nights: 3, available: true,
      priceBreakdown: calculatePriceBreakdown(180, 3),
    });
    await book(newGuest(), stay(listing, "2030-06-03", "2030-06-05"));
    expect(await repo.quote(stay(listing, "2030-06-01", "2030-06-04"))).toMatchObject({ available: false });
    expect(await repo.quote(stay(listing, "2030-06-01", "2030-06-02", 5))).toEqual({ refused: { status: 400, error: "This place allows at most 4 guests" } });
  });

  describe("test cards", () => {
    const card = (number: string) => ({ number, expMonth: 12, expYear: 2030, cvc: "123" });

    test("a declined card books nothing and frees the nights", async () => {
      const listing = await newListing();
      const guest = newGuest();

      expect(await repo.create(guest, stay(listing, "2032-01-10", "2032-01-12"), card("4000000000000002"))).toEqual({ paymentError: "card_declined" });
      expect(await repo.create(guest, stay(listing, "2032-01-10", "2032-01-12"), card("4242424242424241"))).toEqual({ paymentError: "invalid_card" });
      expect(await repo.listForUser(guest.id)).toEqual([]);
      expect(await repo.create(newGuest(), stay(listing, "2032-01-10", "2032-01-12"), card("4242424242424242"))).toMatchObject({ status: "confirmed" });
    });

    test("the slow card leaves a pending booking that holds its nights", async () => {
      const listing = await newListing();

      expect(await repo.create(newGuest(), stay(listing, "2032-02-10", "2032-02-12"), card("4000000000000077"))).toMatchObject({ status: "pending" });
      expect(await repo.create(newGuest(), stay(listing, "2032-02-11", "2032-02-13"))).toBe("unavailable");
    });
  });
});
