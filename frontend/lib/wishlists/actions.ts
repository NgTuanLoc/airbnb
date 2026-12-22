"use server";

import type { z } from "zod";
import { act, invalid, isSafeId, LOGGED_OUT, type ActionResult } from "@/lib/action-result";
import { getSession } from "@/lib/auth/get-session";
import { getRepositories } from "@/lib/repositories";
import { addListingSchema, createWishlistSchema } from "./schemas";

const notFound = (listingId: string): ActionResult => ({ ok: false, error: `Listing '${listingId}' was not found` });

/** A new wishlist of the signed-in user's, holding `listingId` when one is given. */
export async function createWishlist(input: z.input<typeof createWishlistSchema>): Promise<ActionResult> {
  return act("Creating a wishlist", async () => {
    const user = await getSession();
    if (!user) return LOGGED_OUT;
    const parsed = createWishlistSchema.safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    const { name, listingId } = parsed.data;
    const repos = getRepositories();
    if (listingId && !(await repos.listings.findById(listingId))) return notFound(listingId);

    const created = await repos.wishlists.create(user.id, name);
    if (listingId) await repos.wishlists.addListing(user.id, created.id, listingId);
    return { ok: true, data: null };
  });
}

/** Saves a listing to one of the signed-in user's wishlists (saving it twice changes nothing). */
export async function addToWishlist(wishlistId: string, listingId: string): Promise<ActionResult> {
  return act("Saving to a wishlist", async () => {
    const user = await getSession();
    if (!user) return LOGGED_OUT;
    const parsed = addListingSchema.safeParse({ listingId });
    if (!parsed.success) return invalid(parsed.error);
    const repos = getRepositories();
    if (!(await repos.listings.findById(parsed.data.listingId))) return notFound(parsed.data.listingId);
    const saved = isSafeId(wishlistId) && (await repos.wishlists.addListing(user.id, wishlistId, parsed.data.listingId));
    return saved ? { ok: true, data: null } : { ok: false, error: "Wishlist not found" };
  });
}

/** Unsaves a listing: takes it out of every one of the signed-in user's wishlists. */
export async function removeFromWishlists(listingId: string): Promise<ActionResult> {
  return act("Unsaving a listing", async () => {
    const user = await getSession();
    if (!user) return LOGGED_OUT;
    if (!isSafeId(listingId)) return { ok: false, error: "Listing not found" };
    await getRepositories().wishlists.removeListing(user.id, listingId);
    return { ok: true, data: null };
  });
}
