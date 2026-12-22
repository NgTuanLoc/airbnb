import { z } from "zod";
import type { Wishlist } from "@/lib/types";
import { callApi } from "./request";
import { wishlistSchema } from "./schemas";

export const WISHLISTS_QUERY_KEY = ["wishlists"] as const;

export function fetchWishlists(): Promise<Wishlist[]> {
  return callApi("/api/wishlists", z.array(wishlistSchema));
}
