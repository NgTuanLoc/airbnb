// @vitest-environment node
import { refresh } from "next/cache";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { submitReview } from "./actions";
import type { ReviewInput } from "./schemas";
import { getRepositories } from "@/lib/repositories";
import { cookieJar, signIn } from "@/lib/test/next-headers";

vi.mock("next/headers", () => import("@/lib/test/next-headers"));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const DAY = 86_400_000;
const daysFromToday = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
const review = (bookingId: string, more: Partial<ReviewInput> = {}): ReviewInput => ({
  bookingId,
  rating: 5,
  cleanliness: 5,
  accuracy: 4,
  checkIn: 5,
  communication: 5,
  location: 4,
  value: 4,
  body: "Lovely.",
  ...more,
});

// A two-night stay of l1 that ended the given number of days ago (the fake books past dates too). The fake refuses
// overlapping nights, and this file's tests share it: each test ends its stays on other days.
async function stayOf(guest: { id: string; name: string; email: string }, endedDaysAgo: number) {
  const booking = await getRepositories().bookings.create(guest, {
    listingId: "l1",
    checkIn: daysFromToday(-endedDaysAgo - 2),
    checkOut: daysFromToday(-endedDaysAgo),
    guests: { adults: 1, children: 0 },
  });
  if (booking === "unavailable" || "paymentError" in booking || "refused" in booking) throw new Error("unexpected");
  return booking;
}

beforeEach(() => {
  cookieJar.clear();
  vi.mocked(refresh).mockClear();
});

describe("submitReview", () => {
  test("needs a session", async () => {
    expect(await submitReview(review("bk_1"))).toEqual({ ok: false, error: "Log in to continue" });
  });

  test("posts the guest's review of a stay that ended and refreshes the trip page", async () => {
    const guest = signIn();
    const stay = await stayOf(guest, 1);

    expect(await submitReview(review(stay.id))).toEqual({ ok: true, data: null });
    expect(refresh).toHaveBeenCalled();
    expect(await getRepositories().reviews.listMine(guest.id)).toEqual([
      expect.objectContaining({ bookingId: stay.id, subjectId: "l1", rating: 5, body: "Lovely." }),
    ]);
  });

  test("checks the review before the API", async () => {
    signIn();
    expect(await submitReview(review("bk_1", { body: " " }))).toEqual({
      ok: false,
      error: "Tell future guests about your stay",
    });
  });

  test("an id that isn't safe in a path, or someone else's booking, is not found", async () => {
    const stay = await stayOf({ id: `u-${crypto.randomUUID()}`, name: "Bo", email: "bo@example.com" }, 3);
    signIn();

    expect(await submitReview(review(".."))).toEqual({ ok: false, error: "Booking not found" });
    expect(await submitReview(review(stay.id))).toEqual({ ok: false, error: "Booking not found" });
  });

  test("passes the API's refusal on: a stay is reviewed once", async () => {
    const guest = signIn();
    const stay = await stayOf(guest, 5);
    await submitReview(review(stay.id));
    vi.mocked(refresh).mockClear();

    expect(await submitReview(review(stay.id))).toEqual({ ok: false, error: "You've already reviewed this stay." });
    expect(refresh).not.toHaveBeenCalled();
  });
});
