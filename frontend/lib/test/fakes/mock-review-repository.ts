import type { ReviewRepository } from "@/lib/repositories/review-repository";
import { isReviewable, REVIEW_WINDOW_DAYS } from "@/lib/reviews/window";
import { reviews } from "@/lib/test/fixtures/reviews";
import type { Booking, MyReview, ReviewSummary } from "@/lib/types";
import { mockBookingRepository } from "./mock-booking-repository";

// The guests' reviews, in memory, by author id.
const posted = new Map<string, MyReview[]>();

const today = (): string => new Date().toISOString().slice(0, 10);

/** The fixtures have no category ratings or mentions: only the stars add up. */
function summarize(ratings: number[]): ReviewSummary {
  const count = ratings.length;
  return {
    count,
    average: count === 0 ? 0 : Math.round((ratings.reduce((sum, rating) => sum + rating, 0) / count) * 100) / 100,
    distribution: [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: ratings.filter((rating) => rating === stars).length,
    })),
    categories: null,
    mentions: [],
  };
}

/** The API's refusals, in its order and words. */
function refusal(booking: Booking): string | null {
  if (booking.status !== "confirmed") return "Only a confirmed stay can be reviewed.";
  if (today() < booking.checkOut) return "You can review this stay once it ends.";
  if (!isReviewable(booking, today())) return `Reviews close ${REVIEW_WINDOW_DAYS} days after checkout.`;
  if ([...posted.values()].flat().some((review) => review.bookingId === booking.id))
    return "You've already reviewed this stay.";
  return null;
}

export const mockReviewRepository: ReviewRepository = {
  findByListingId(listingId) {
    return Promise.resolve(reviews.filter((r) => r.listingId === listingId));
  },

  summaryFor(subjectId) {
    return Promise.resolve(summarize(reviews.filter((r) => r.listingId === subjectId).map((r) => r.rating)));
  },

  listMine(userId) {
    return Promise.resolve(posted.get(userId) ?? []);
  },

  async submit(author, review) {
    const booking = await mockBookingRepository.findById(author.id, review.bookingId);
    // Its host can read the booking too, but only its guest reviews it.
    if (booking?.guestId !== author.id) return "not-found";
    const refused = refusal(booking);
    if (refused) return { refused };
    const mine: MyReview = {
      id: crypto.randomUUID(),
      bookingId: booking.id,
      subjectId: booking.listingId,
      rating: review.rating,
      body: review.body,
      createdAt: new Date().toISOString(),
    };
    posted.set(author.id, [mine, ...(posted.get(author.id) ?? [])]);
    return "created";
  },
};
