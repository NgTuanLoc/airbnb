import { z } from "zod";
import { wishlistSchema } from "@/lib/api-client/schemas";
import type { Wishlist } from "@/lib/types";
import type { WishlistRepository } from "../wishlist-repository";
import { apiCall, apiError, expectData } from "./api-call";

/** Wishlists in the API, which scopes every call by the session's user (so the user ids here go unused). */
export function createHttpWishlistRepository(baseUrl: string): WishlistRepository {
  const path = "/api/wishlists";

  // A list that isn't the user's is a 404, which reads as null.
  async function ownList(method: "GET" | "POST", target: string, body?: unknown): Promise<Wishlist | null> {
    const result = await apiCall(baseUrl, method, target, wishlistSchema, { body });
    return result.status === 404 ? null : expectData(result, method, target);
  }

  return {
    async listForUser() {
      return expectData(await apiCall(baseUrl, "GET", path, z.array(wishlistSchema)), "GET", path);
    },
    findById: (_userId, id) => ownList("GET", `${path}/${encodeURIComponent(id)}`),
    async create(_userId, name) {
      return expectData(await apiCall(baseUrl, "POST", path, wishlistSchema, { body: { name } }), "POST", path);
    },
    addListing: (_userId, wishlistId, listingId) => ownList("POST", `${path}/${encodeURIComponent(wishlistId)}/listings`, { listingId }),
    async removeListing(_userId, listingId) {
      const target = `${path}/saved/${encodeURIComponent(listingId)}`;
      const result = await apiCall(baseUrl, "DELETE", target, z.unknown());
      if (result.status !== 204) throw apiError(result, "DELETE", target);
    },
  };
}
