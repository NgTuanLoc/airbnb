import type { ReviewInput } from "@/lib/reviews/schemas";
import type { MyReview, Review, ReviewSummary } from "@/lib/types";

export interface ReviewRepository {
  findByListingId(listingId: string): Promise<Review[]>;
  /**
   * A subject's reviews added up: what the listing page shows above them. Null when it can't be read: it decorates the
   * reviews, so an outage never breaks the page.
   */
  summaryFor(subjectId: string): Promise<ReviewSummary | null>;
  /** The signed-in guest's reviews (the API reads the session; the fake goes by the id). */
  listMine(userId: string): Promise<MyReview[]>;
  /**
   * Reviews a stay of the signed-in guest's. Not found when the booking isn't theirs; refused, in the API's words, when the
   * stay can't be reviewed now (not over, too long ago, reviewed already).
   */
  submit(
    author: { id: string; name: string },
    review: ReviewInput,
  ): Promise<"created" | "not-found" | { refused: string }>;
}
