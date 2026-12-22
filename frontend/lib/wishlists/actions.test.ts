// @vitest-environment node
import { beforeEach, describe, expect, test, vi } from "vitest";
import { addToWishlist, createWishlist, removeFromWishlists } from "./actions";
import { getRepositories } from "@/lib/repositories";
import { cookieJar, signIn } from "@/lib/test/next-headers";

vi.mock("next/headers", () => import("@/lib/test/next-headers"));

const refused = (error: string) => ({ ok: false, error });
const done = { ok: true, data: null };
const listsOf = (userId: string) => getRepositories().wishlists.listForUser(userId);

beforeEach(() => cookieJar.clear());

describe("wishlist actions", () => {
  test("each needs a session", async () => {
    expect(await createWishlist({ name: "x" })).toEqual(refused("Log in to continue"));
    expect(await addToWishlist("w", "l1")).toEqual(refused("Log in to continue"));
    expect(await removeFromWishlists("l1")).toEqual(refused("Log in to continue"));
  });

  test("creates a list, with or without a first listing", async () => {
    const user = signIn();

    expect(await createWishlist({ name: "  Summer  " })).toEqual(done);
    expect(await createWishlist({ name: "Cabins", listingId: "l1" })).toEqual(done);

    const lists = await listsOf(user.id);
    expect(lists.map((w) => [w.name, w.listingIds])).toEqual([["Cabins", ["l1"]], ["Summer", []]]);
  });

  test.each([
    [{ name: "" }, "Give your wishlist a name"],
    [{ name: "   " }, "Give your wishlist a name"],
    [{ name: "x".repeat(51) }, "Wishlist names can be at most 50 characters"],
    [{ name: "X", listingId: "l999" }, "Listing 'l999' was not found"],
  ])("refuses %o", async (input, message) => {
    const user = signIn();
    expect(await createWishlist(input)).toEqual(refused(message));
    expect(await listsOf(user.id)).toEqual([]);
  });

  test("adds a listing to a list", async () => {
    const user = signIn();
    const list = await getRepositories().wishlists.create(user.id, "Trip");

    expect(await addToWishlist(list.id, "l2")).toEqual(done);
    expect((await listsOf(user.id))[0].listingIds).toEqual(["l2"]);
  });

  test("another user's list, an id that isn't one, or an unknown listing is not found", async () => {
    const owner = signIn();
    const list = await getRepositories().wishlists.create(owner.id, "Private");
    expect(await addToWishlist(list.id, "l999")).toEqual(refused("Listing 'l999' was not found"));

    signIn();
    const add = vi.spyOn(getRepositories().wishlists, "addListing");
    expect(await addToWishlist(list.id, "l2")).toEqual(refused("Wishlist not found"));
    expect(await addToWishlist("..", "l2")).toEqual(refused("Wishlist not found"));
    expect(add).toHaveBeenCalledTimes(1);
    add.mockRestore();
  });

  test("unsaving takes the listing out of every list", async () => {
    const user = signIn();
    await createWishlist({ name: "A", listingId: "l3" });
    await createWishlist({ name: "B", listingId: "l3" });

    expect(await removeFromWishlists("l3")).toEqual(done);
    expect((await listsOf(user.id)).every((w) => w.listingIds.length === 0)).toBe(true);
    expect(await removeFromWishlists("..")).toEqual(refused("Listing not found"));
  });
});
