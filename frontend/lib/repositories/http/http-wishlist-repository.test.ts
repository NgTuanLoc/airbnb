// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: (name: string) => (name === "session" ? { value: "tok_abc" } : undefined) }),
}));

import { createHttpWishlistRepository } from "./http-wishlist-repository";

const BASE = "http://backend.test";
const repo = createHttpWishlistRepository(BASE);
const wishlist = { id: "w1", name: "Summer", listingIds: ["l1"], createdAt: "2026-12-22T03:15:01.1234567+00:00" };
const reply = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });
const okReply = (data: unknown, status = 200) => reply(status, { success: true, data });
const notFound = () => reply(404, { success: false, error: "Wishlist not found" });

let fetchSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  fetchSpy = vi.spyOn(globalThis, "fetch");
});
afterEach(() => vi.restoreAllMocks());

const call = () => {
  const [url, init] = fetchSpy.mock.calls.at(-1)!;
  const request = init as RequestInit;
  return { url: String(url), method: request.method, headers: request.headers, body: request.body ? JSON.parse(request.body as string) : undefined };
};

describe("createHttpWishlistRepository", () => {
  test("listForUser and findById read the signed-in guest's lists; someone else's is null", async () => {
    fetchSpy.mockResolvedValueOnce(okReply([wishlist])).mockResolvedValueOnce(okReply(wishlist)).mockResolvedValueOnce(notFound());

    expect(await repo.listForUser("g1")).toEqual([wishlist]);
    expect(call()).toMatchObject({ url: `${BASE}/api/wishlists`, method: "GET", headers: { authorization: "Bearer tok_abc" } });
    expect(await repo.findById("g1", "w1")).toEqual(wishlist);
    expect(call().url).toBe(`${BASE}/api/wishlists/w1`);
    expect(await repo.findById("g1", "w9")).toBeNull();
  });

  test("create posts the name, and addListing the listing; a list that isn't the guest's is null", async () => {
    const empty = { ...wishlist, listingIds: [] };
    fetchSpy.mockResolvedValueOnce(okReply(empty, 201)).mockResolvedValueOnce(okReply(wishlist)).mockResolvedValueOnce(notFound());

    expect(await repo.create("g1", "Summer")).toEqual(empty);
    expect(call()).toMatchObject({ url: `${BASE}/api/wishlists`, method: "POST", body: { name: "Summer" } });
    expect(await repo.addListing("g1", "w1", "l1")).toEqual(wishlist);
    expect(call()).toMatchObject({ url: `${BASE}/api/wishlists/w1/listings`, method: "POST", body: { listingId: "l1" } });
    expect(await repo.addListing("g1", "w9", "l1")).toBeNull();
  });

  test("removeListing unsaves the listing from every list", async () => {
    fetchSpy.mockResolvedValueOnce(reply(204)).mockResolvedValueOnce(reply(500, { success: false, error: "boom" }));

    await repo.removeListing("g1", "l1");
    expect(call()).toMatchObject({ url: `${BASE}/api/wishlists/saved/l1`, method: "DELETE" });
    await expect(repo.removeListing("g1", "l1")).rejects.toThrow("DELETE /api/wishlists/saved/l1 failed with 500");
  });
});
