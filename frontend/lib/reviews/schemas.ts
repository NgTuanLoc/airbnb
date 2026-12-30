import { z } from "zod";
// The one generated file, not the barrel: the review form is a client component.
import {
  postApiReviewsBodyBodyMax,
  postApiReviewsBodyBookingIdMax,
} from "@/lib/api-client/generated/postApiReviewsBody.zod";

/** Airbnb's six categories, in its order, as the API names them. */
export const REVIEW_CATEGORIES = [
  { key: "cleanliness", label: "Cleanliness" },
  { key: "accuracy", label: "Accuracy" },
  { key: "checkIn", label: "Check-in" },
  { key: "communication", label: "Communication" },
  { key: "location", label: "Location" },
  { key: "value", label: "Value" },
] as const;

const stars = (message: string) => z.int(message).min(1, message).max(5, message);

/** A guest's review of a stay, as the form sends it and the API takes it (the limits are the contract's). */
export const reviewInputSchema = z.object({
  bookingId: z.string().min(1).max(postApiReviewsBodyBookingIdMax),
  rating: stars("Rate your stay"),
  cleanliness: stars("Rate the cleanliness"),
  accuracy: stars("Rate the accuracy"),
  checkIn: stars("Rate the check-in"),
  communication: stars("Rate the communication"),
  location: stars("Rate the location"),
  value: stars("Rate the value"),
  body: z
    .string()
    .trim()
    .min(1, "Tell future guests about your stay")
    .max(postApiReviewsBodyBodyMax, "Keep it under 1,000 characters"),
});

export type ReviewInput = z.infer<typeof reviewInputSchema>;

/** The form's fields: a star left unpicked reads as 0, which the schema refuses with its category's name. */
export function toReviewInput(bookingId: string, form: FormData): ReviewInput {
  const star = (name: string) => Number(form.get(name) ?? 0);
  return {
    bookingId,
    rating: star("rating"),
    cleanliness: star("cleanliness"),
    accuracy: star("accuracy"),
    checkIn: star("checkIn"),
    communication: star("communication"),
    location: star("location"),
    value: star("value"),
    body: String(form.get("body") ?? ""),
  };
}
