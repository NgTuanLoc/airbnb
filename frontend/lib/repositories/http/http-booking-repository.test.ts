// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const store = vi.hoisted(() => ({ token: "tok_abc" as string | undefined }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "10.0.0.1, 203.0.113.7" }),
  cookies: async () => ({ get: (name: string) => (name === "session" && store.token ? { value: store.token } : undefined) }),
}));

import { createHttpBookingRepository } from "./http-booking-repository";

const BASE = "http://backend.test";
const repo = createHttpBookingRepository(BASE);
const booking = {
  id: "bk_1", listingId: "l1", hostId: "h1", guestId: "g1", guestName: "Ana", guestEmail: "ana@example.com",
  checkIn: "2030-01-01", checkOut: "2030-01-03", guests: { adults: 2, children: 0 },
  priceBreakdown: { lineItems: [{ label: "2 nights", amount: 200 }], total: 200 }, status: "confirmed", createdAt: "2026-01-01T00:00:00Z",
};
const guest = { id: "g1", name: "Ana", email: "ana@example.com" };
const input = { listingId: "hl-1", checkIn: "2030-01-01", checkOut: "2030-01-03", guests: { adults: 2, children: 1 } };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const okReply = (data: unknown, status = 200) => reply(status, { success: true, data });

let fetchSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  store.token = "tok_abc";
  fetchSpy = vi.spyOn(globalThis, "fetch");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const lastCall = () => {
  const [url, init] = fetchSpy.mock.calls.at(-1)!;
  return { url: String(url), init: init as RequestInit };
};

describe("createHttpBookingRepository", () => {
  test("listForUser and listForHost call mine and hosting with the bearer", async () => {
    fetchSpy.mockResolvedValueOnce(okReply([booking])).mockResolvedValueOnce(okReply([booking]));

    expect(await repo.listForUser("g1")).toEqual([booking]);
    expect(lastCall().url).toBe(`${BASE}/api/bookings/mine`);
    expect(lastCall().init.headers).toMatchObject({ authorization: "Bearer tok_abc" });
    expect(await repo.listForHost("h1")).toEqual([booking]);
    expect(lastCall().url).toBe(`${BASE}/api/bookings/hosting`);
  });

  test("passes the visitor's IP on, so the API limits each visitor and not the whole site", async () => {
    fetchSpy.mockResolvedValueOnce(okReply([booking]));
    await repo.listForUser("g1");
    expect(lastCall().init.headers).toMatchObject({ "x-forwarded-for": "203.0.113.7" });
  });

  test("findById maps 404 to null", async () => {
    fetchSpy.mockResolvedValueOnce(okReply(booking)).mockResolvedValueOnce(reply(404, { success: false, error: "Booking not found" }));

    expect(await repo.findById("g1", "bk_1")).toEqual(booking);
    expect(lastCall().url).toBe(`${BASE}/api/bookings/bk_1`);
    expect(await repo.findById("g1", "bk_2")).toBeNull();
  });

  test("create posts the request, which the API prices itself, and maps 201 and 409", async () => {
    fetchSpy.mockResolvedValueOnce(okReply(booking, 201)).mockResolvedValueOnce(reply(409, { success: false, error: "taken" }));

    expect(await repo.create(guest, input)).toEqual(booking);
    expect(lastCall().url).toBe(`${BASE}/api/bookings`);
    expect(lastCall().init.method).toBe("POST");
    expect(JSON.parse(lastCall().init.body as string)).toEqual({
      listingId: "hl-1", checkIn: "2030-01-01", checkOut: "2030-01-03", adults: 2, children: 1,
    });
    expect(await repo.create(guest, input)).toBe("unavailable");
  });

  test("create passes the card through and maps 202, 402 and 400 invalid_card", async () => {
    const card = { number: "4242424242424242", expMonth: 12, expYear: 2030, cvc: "123" };
    const pending = { ...booking, status: "pending" };
    fetchSpy
      .mockResolvedValueOnce(okReply(pending, 202))
      .mockResolvedValueOnce(reply(402, { success: false, error: "Your card has insufficient funds", code: "insufficient_funds" }))
      .mockResolvedValueOnce(reply(400, { success: false, error: "Check your card details", code: "invalid_card" }));

    expect(await repo.create(guest, { ...input, listingId: "l1" }, card)).toEqual(pending);
    expect(JSON.parse(lastCall().init.body as string).card).toEqual(card);
    expect(await repo.create(guest, { ...input, listingId: "l1" }, card)).toEqual({ paymentError: "insufficient_funds" });
    expect(await repo.create(guest, { ...input, listingId: "l1" }, card)).toEqual({ paymentError: "invalid_card" });
  });

  test("create passes the API's refusals on: an unknown listing (404) and any other 400", async () => {
    fetchSpy
      .mockResolvedValueOnce(reply(404, { success: false, error: "Listing 'l9' was not found" }))
      .mockResolvedValueOnce(reply(400, { success: false, error: "You can't book your own listing" }));

    expect(await repo.create(guest, input)).toEqual({ refused: { status: 404, error: "Listing 'l9' was not found" } });
    expect(await repo.create(guest, input)).toEqual({ refused: { status: 400, error: "You can't book your own listing" } });
  });

  test("quote asks the API without a session for the whole party, and passes its refusals on", async () => {
    store.token = undefined;
    const quote = { listingId: "hl-1", title: "Cabin", checkIn: "2030-01-01", checkOut: "2030-01-03", nights: 2, available: true, priceBreakdown: booking.priceBreakdown };
    fetchSpy
      .mockResolvedValueOnce(okReply(quote))
      .mockResolvedValueOnce(reply(400, { success: false, error: "This place allows at most 2 guests" }));

    expect(await repo.quote(input)).toEqual(quote);
    expect(lastCall().url).toBe(`${BASE}/api/listings/hl-1/quote?checkIn=2030-01-01&checkOut=2030-01-03&guests=3`);
    expect(lastCall().init.headers).not.toHaveProperty("authorization");
    expect(await repo.quote(input)).toEqual({ refused: { status: 400, error: "This place allows at most 2 guests" } });
  });

  test("cancel maps 200, 404 and 409 trip_started", async () => {
    const cancelled = { ...booking, status: "cancelled", cancelledAt: "2026-02-01T00:00:00Z" };
    fetchSpy
      .mockResolvedValueOnce(okReply(cancelled))
      .mockResolvedValueOnce(reply(404, { success: false, error: "x" }))
      .mockResolvedValueOnce(reply(409, { success: false, error: "This trip has already started", code: "trip_started" }))
      .mockResolvedValueOnce(reply(409, { success: false, error: "This booking just changed. Try again.", code: "booking_changed" }));

    expect(await repo.cancel("g1", "bk_1")).toEqual(cancelled);
    expect(lastCall().url).toBe(`${BASE}/api/bookings/bk_1/cancel`);
    expect(await repo.cancel("g1", "bk_1")).toBe("not-found");
    expect(await repo.cancel("g1", "bk_1")).toBe("started");
    // Any other conflict is not "already started".
    await expect(repo.cancel("g1", "bk_1")).rejects.toThrow("failed with 409");
  });

  test("availability needs no auth", async () => {
    store.token = undefined;
    const stays = [{ checkIn: "2030-01-01", checkOut: "2030-01-03" }];
    fetchSpy.mockResolvedValueOnce(okReply(stays));

    expect(await repo.availability("l1")).toEqual(stays);
    expect(lastCall().url).toBe(`${BASE}/api/bookings/availability?listingId=l1`);
    expect(lastCall().init.headers).not.toHaveProperty("authorization");
  });

  test("a 500 or an invalid payload throws", async () => {
    fetchSpy.mockResolvedValueOnce(reply(500, { success: false, error: "boom" })).mockResolvedValueOnce(okReply([{ id: 1 }]));

    await expect(repo.listForUser("g1")).rejects.toThrow("failed with 500");
    await expect(repo.listForUser("g1")).rejects.toThrow("failed with 200");
  });

  test("without a session cookie every call but availability throws", async () => {
    store.token = undefined;

    for (const call of [
      () => repo.listForUser("g1"), () => repo.listForHost("h1"), () => repo.findById("g1", "x"),
      () => repo.create(guest, input), () => repo.cancel("g1", "x"),
    ]) {
      await expect(call()).rejects.toThrow("No session for the API");
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
