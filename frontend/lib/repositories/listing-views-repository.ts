import type { WeeklyViews } from "@/lib/insights/views";

/** How often a listing was viewed lately; null when the backend can't say. */
export interface ListingViewsRepository {
  weekly(listingId: string): Promise<WeeklyViews | null>;
}
