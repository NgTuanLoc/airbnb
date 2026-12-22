import { afterEach, expect, test, vi } from "vitest";
import { fetchWishlists } from "./wishlists";

const wishlist = { id: "w1", name: "Summer trip", listingIds: ["l1"], createdAt: "2026-01-01T00:00:00.000Z" };

function mockFetch(body: unknown, ok = true) {
  return vi.fn().mockResolvedValue({ ok, json: async () => body } as Response);
}

afterEach(() => vi.unstubAllGlobals());

test("fetchWishlists returns the saved wishlists", async () => {
  vi.stubGlobal("fetch", mockFetch({ success: true, data: [wishlist] }));
  await expect(fetchWishlists()).resolves.toEqual([wishlist]);
});
