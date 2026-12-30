import { z } from "zod";
import { BookingDto, ExperienceDto, ListingDto, PageMeta, ReviewDto as GeneratedReviewDto, ServiceDto } from "./generated";

// The API's wire schemas are generated from its OpenAPI document (./generated: `npm run api:generate`). Here: the
// envelope around any of them, the values the contract types only as strings, and what only the Next server serves
// until the backend does (host listings' city and status, wishlists).

export {
  CityDto as citySchema,
  ExperienceDto as experienceSchema,
  HostDto as hostSchema,
  MyReviewDto as myReviewSchema,
  QuoteDto as quoteSchema,
  ReviewSummaryDto as reviewSummarySchema,
  ServiceDto as serviceSchema,
  StayDto as staySchema,
  UserDto as userSchema,
  WishlistDto as wishlistSchema,
} from "./generated";

/** The backend's `{ success, data?, error?, meta?, code? }` envelope around any payload schema. */
export function envelopeSchema<T extends z.ZodType>(data: T) {
  return z.object({
    success: z.boolean(),
    data: data.optional(),
    error: z.string().optional(),
    meta: PageMeta.optional(),
    code: z.string().optional(),
  });
}

export const listingSchema = ListingDto.extend({
  /** Host listings only: the HOST_CITIES id the host picked. */
  cityId: z.string().optional(),
  /** Host listings can be unlisted; the API's leave it out, meaning listed. */
  status: z.enum(["listed", "unlisted"]).optional(),
});

export const listingsEnvelopeSchema = envelopeSchema(z.array(listingSchema));

export const experiencesEnvelopeSchema = envelopeSchema(z.array(ExperienceDto));

export const servicesEnvelopeSchema = envelopeSchema(z.array(ServiceDto));

/** The backend's review shape; the HTTP repository maps it to the frontend `Review`. */
export const reviewDtoSchema = GeneratedReviewDto.extend({ subjectType: z.enum(["stay", "experience", "service"]) });

export type ReviewDto = z.infer<typeof reviewDtoSchema>;

export const bookingSchema = BookingDto.extend({ status: z.enum(["pending", "confirmed", "declined", "cancelled"]) });
