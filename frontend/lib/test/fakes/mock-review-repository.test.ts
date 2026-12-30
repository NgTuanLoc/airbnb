import { describe, expect, test } from "vitest";
import { getRepositories } from "@/lib/repositories";
import { mockReviewRepository } from "./mock-review-repository";

const DAY = 86_400_000;
const daysFromToday = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
const guest = () => ({ id: `u-${crypto.randomUUID()}`, name: "Ana", email: "ana@example.com" });
const review = (bookingId: string) => ({
  bookingId,
  rating: 4,
  cleanliness: 5,
  accuracy: 4,
  checkIn: 5,
  communication: 5,
  location: 4,
  value: 3,
  body: "Lovely.",
});

async function stayOf(user: ReturnType<typeof guest>, checkOutInDays: number) {
  const booking = await getRepositories().bookings.create(user, {
    listingId: "l2",
    checkIn: daysFromToday(checkOutInDays - 2),
    checkOut: daysFromToday(checkOutInDays),
    guests: { adults: 1, children: 0 },
  });
  if (booking === "unavailable" || "paymentError" in booking || "refused" in booking) throw new Error("unexpected");
  return booking;
}

describe("mockReviewRepository", () => {
  test("findByListingId returns only that listing's reviews", async () => {
    const result = await mockReviewRepository.findByListingId("l1");
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((r) => r.listingId === "l1")).toBe(true);
  });

  test("findByListingId returns an empty array for an unknown listing", async () => {
    expect(await mockReviewRepository.findByListingId("nope")).toEqual([]);
  });

  test("summaryFor adds up the fixtures' reviews of a subject, stars 5 down to 1", async () => {
    const reviews = await mockReviewRepository.findByListingId("l1");
    const summary = await mockReviewRepository.summaryFor("l1");
    expect(summary?.count).toBe(reviews.length);
    expect(summary?.distribution.map((star) => star.stars)).toEqual([5, 4, 3, 2, 1]);
    expect(summary?.distribution.reduce((sum, star) => sum + star.count, 0)).toBe(reviews.length);
  });

  test("a guest reviews a stay that ended once, and lists it as theirs", async () => {
    const user = guest();
    const stay = await stayOf(user, -1);

    expect(await mockReviewRepository.submit(user, review(stay.id))).toBe("created");
    expect(await mockReviewRepository.submit(user, review(stay.id))).toEqual({
      refused: "You've already reviewed this stay.",
    });
    expect(await mockReviewRepository.listMine(user.id)).toEqual([
      expect.objectContaining({ bookingId: stay.id, subjectId: "l2", rating: 4 }),
    ]);
  });

  test("a stay that hasn't ended can't be reviewed, and someone else's isn't found", async () => {
    const user = guest();
    const upcoming = await stayOf(user, 30);

    expect(await mockReviewRepository.submit(user, review(upcoming.id))).toEqual({
      refused: "You can review this stay once it ends.",
    });
    expect(await mockReviewRepository.submit(guest(), review(upcoming.id))).toBe("not-found");
  });
});
