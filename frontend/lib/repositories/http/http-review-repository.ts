import { z } from "zod";
import { myReviewSchema, reviewDtoSchema, reviewSummarySchema, type ReviewDto } from "@/lib/api-client/schemas";
import { logError } from "@/lib/observability/log";
import type { Review } from "@/lib/types";
import type { ReviewRepository } from "../review-repository";
import { apiCall, expectData } from "./api-call";
import { apiFetch } from "./api-fetch";

// UTC so the server's timezone can never shift a review into another month.
const MONTH_YEAR = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

export function toReview(dto: ReviewDto): Review {
  return {
    id: dto.id,
    listingId: dto.subjectId,
    authorName: dto.authorName,
    authorAvatar: dto.authorAvatar,
    date: MONTH_YEAR.format(new Date(dto.createdAt)),
    rating: dto.rating,
    body: dto.body,
  };
}

/** Reviews in the backend: reading them is public; the guest's own and a new one go with the session's bearer. */
export function createHttpReviewRepository(baseUrl: string): ReviewRepository {
  async function get<T extends z.ZodType>(path: string, schema: T): Promise<z.infer<T>> {
    const data = await apiFetch(baseUrl, path, schema);
    if (data === null) throw new Error(`GET ${path} returned 404`);
    return data;
  }

  return {
    async findByListingId(listingId) {
      return (await get(`/api/reviews?subjectId=${encodeURIComponent(listingId)}`, z.array(reviewDtoSchema))).map(
        toReview,
      );
    },
    async summaryFor(subjectId) {
      try {
        return await apiFetch(
          baseUrl,
          `/api/reviews/summary?subjectId=${encodeURIComponent(subjectId)}`,
          reviewSummarySchema,
        );
      } catch (error) {
        logError(`Reading the review summary of ${subjectId} failed`, error);
        return null;
      }
    },
    async listMine() {
      return expectData(
        await apiCall(baseUrl, "GET", "/api/reviews/mine", z.array(myReviewSchema)),
        "GET",
        "/api/reviews/mine",
      );
    },
    async submit(_author, review) {
      // The API takes the author from the session and the stay from the booking.
      const result = await apiCall(baseUrl, "POST", "/api/reviews", reviewDtoSchema, { body: review });
      if (result.status === 404) return "not-found";
      if (result.status === 409) return { refused: result.error ?? "This stay can't be reviewed now." };
      expectData(result, "POST", "/api/reviews");
      return "created";
    },
  };
}
