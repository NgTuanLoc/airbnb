"use server";

import { refresh } from "next/cache";
import { act, invalid, isSafeId, LOGGED_OUT, type ActionResult, type Failure } from "@/lib/action-result";
import { getSession, getSessionToken } from "@/lib/auth/get-session";
import { getRepositories } from "@/lib/repositories";
import type { Listing } from "@/lib/types";
import { checkUploadedPhotos } from "./photo-status";
import { hostListingInputSchema, listingStatusSchema, type HostListingInput } from "./schemas";

type Saved = ActionResult<Pick<Listing, "id">>;
const NOT_FOUND: Failure = { ok: false, error: "Listing not found" };

/** Checks a listing, its uploads included (processed, and the signed-in user's own), then writes it as its host. */
function save(name: string, input: HostListingInput, write: (hostId: string, data: HostListingInput) => Promise<Listing | null>): Promise<Saved> {
  return act(name, async () => {
    const user = await getSession();
    if (!user) return LOGGED_OUT;
    const parsed = hostListingInputSchema.safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    const photoProblem = await checkUploadedPhotos(parsed.data.photos, await getSessionToken());
    if (photoProblem) return { ok: false, error: photoProblem };

    const listing = await write(user.id, parsed.data);
    return listing ? { ok: true, data: { id: listing.id } } : NOT_FOUND;
  });
}

/** Publishes a listing of the signed-in user's (the API gives a host a profile with their first one). */
export async function createHostListing(input: HostListingInput): Promise<Saved> {
  return save("Publishing a listing", input, (hostId, data) => getRepositories().hostListings.create(hostId, data));
}

/** Saves changes to one of the signed-in user's listings; it keeps its status. */
export async function updateHostListing(id: string, input: HostListingInput): Promise<Saved> {
  return save("Saving a listing", input, async (hostId, data) =>
    isSafeId(id) ? getRepositories().hostListings.update(hostId, id, data) : null);
}

/** Lists or unlists one of the signed-in user's listings, and refreshes the page. */
export async function setHostListingStatus(id: string, status: "listed" | "unlisted"): Promise<ActionResult> {
  return act("Changing a listing's status", async () => {
    const user = await getSession();
    if (!user) return LOGGED_OUT;
    const parsed = listingStatusSchema.safeParse({ status });
    if (!parsed.success) return invalid(parsed.error);
    const listing = isSafeId(id) && (await getRepositories().hostListings.setStatus(user.id, id, parsed.data.status));
    if (!listing) return NOT_FOUND;
    refresh();
    return { ok: true, data: null };
  });
}
