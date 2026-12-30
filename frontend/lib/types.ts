import type { z } from "zod";
import type {
  bookingSchema,
  citySchema,
  experienceSchema,
  hostSchema,
  listingSchema,
  myReviewSchema,
  quoteSchema,
  reviewSummarySchema,
  serviceSchema,
  staySchema,
  userSchema,
  wishlistSchema,
} from "@/lib/api-client/schemas";

// What goes over the wire is inferred from the API's schemas (lib/api-client/schemas.ts, generated from its OpenAPI
// document), so a contract change reaches every use through tsc.
export type Listing = z.infer<typeof listingSchema>;
export type Host = z.infer<typeof hostSchema>;
export type City = z.infer<typeof citySchema>;
export type Experience = z.infer<typeof experienceSchema>;
export type Service = z.infer<typeof serviceSchema>;
export type User = z.infer<typeof userSchema>;
export type Wishlist = z.infer<typeof wishlistSchema>;
export type Booking = z.infer<typeof bookingSchema>;
export type Stay = z.infer<typeof staySchema>;
export type Quote = z.infer<typeof quoteSchema>;
export type PriceBreakdown = Booking["priceBreakdown"];
/** A subject's reviews added up: stars 5 down to 1, category averages (stays only) and what guests mention. */
export type ReviewSummary = z.infer<typeof reviewSummarySchema>;
/** One of the signed-in guest's reviews, with the stay it reviews. */
export type MyReview = z.infer<typeof myReviewSchema>;

export interface Review {
  id: string;
  listingId: string;
  authorName: string;
  authorAvatar: string;
  date: string;
  rating: number;
  body: string;
}

export const CATEGORIES = [
  "All",
  "Cabins",
  "Beachfront",
  "Countryside",
  "Amazing views",
  "Tiny homes",
  "Lakefront",
  "Trending",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const EXPERIENCE_CATEGORIES = [
  "All",
  "Food & drink",
  "Art & culture",
  "Nature",
  "Sports",
  "Wellness",
] as const;

export type ExperienceCategory = (typeof EXPERIENCE_CATEGORIES)[number];

export const SERVICE_CATEGORIES = [
  "All",
  "Photography",
  "Chefs",
  "Massage",
  "Training",
  "Hair & makeup",
] as const;

export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];
