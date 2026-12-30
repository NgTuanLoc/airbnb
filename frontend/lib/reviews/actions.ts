"use server";

import { refresh } from "next/cache";
import { act, invalid, isSafeId, LOGGED_OUT, type ActionResult } from "@/lib/action-result";
import { getSession } from "@/lib/auth/get-session";
import { getRepositories } from "@/lib/repositories";
import { reviewInputSchema, type ReviewInput } from "./schemas";

const NOT_FOUND = { ok: false, error: "Booking not found" } as const;

/** Posts the signed-in guest's review of their stay, then refreshes the trip page (which shows it). */
export async function submitReview(input: ReviewInput): Promise<ActionResult> {
  return act("Reviewing a stay", async () => {
    const user = await getSession();
    if (!user) return LOGGED_OUT;
    const parsed = reviewInputSchema.safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    if (!isSafeId(parsed.data.bookingId)) return NOT_FOUND;

    const result = await getRepositories().reviews.submit({ id: user.id, name: user.name }, parsed.data);
    if (result === "not-found") return NOT_FOUND;
    if (result !== "created") return { ok: false, error: result.refused };
    refresh();
    return { ok: true, data: null };
  });
}
