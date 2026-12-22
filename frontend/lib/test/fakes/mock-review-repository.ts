import type { Review } from "@/lib/types";
import { reviews } from "@/lib/test/fixtures/reviews";
import type { ReviewRepository } from "@/lib/repositories/review-repository";

export const mockReviewRepository: ReviewRepository = {
  findByListingId(listingId: string): Promise<Review[]> {
    return Promise.resolve(reviews.filter((r) => r.listingId === listingId));
  },
};
