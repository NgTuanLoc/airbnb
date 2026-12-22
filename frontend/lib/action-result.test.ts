// @vitest-environment node
import { redirect } from "next/navigation";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { act, invalid, isSafeId } from "./action-result";

afterEach(() => vi.restoreAllMocks());

test("act answers what the action answers", async () => {
  await expect(act("Saving", async () => ({ ok: true, data: 1 }))).resolves.toEqual({ ok: true, data: 1 });
});

test("act turns a throw (the API down) into a message to retry, and logs it", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});

  const result = await act("Saving a wishlist", () => Promise.reject(new Error("fetch failed")));

  expect(result).toEqual({ ok: false, error: "Something went wrong. Try again." });
  expect(log).toHaveBeenCalledWith("Saving a wishlist failed", expect.any(Error));
});

test("act lets Next's own errors through, like redirect()", async () => {
  await expect(act("Saving", async () => redirect("/trips"))).rejects.toThrow("NEXT_REDIRECT");
});

test("invalid names the input's first problem", () => {
  const parsed = z.object({ name: z.string().min(1, "Name your wishlist") }).safeParse({ name: "" });

  expect(parsed.success || invalid(parsed.error)).toEqual({ ok: false, error: "Name your wishlist" });
});

test("isSafeId takes the API's ids and nothing an API path could resolve elsewhere", () => {
  for (const id of ["bk_0193c3a4e5f67890abcdef0123456789", "l12", "hl-0193c3a4-e5f6-7890-abcd-ef0123456789", "0193c3a4-e5f6-7890-abcd-ef0123456789"]) {
    expect(isSafeId(id)).toBe(true);
  }
  for (const id of ["..", "a/b", "l1/../../auth/logout", "", "x".repeat(101), 12, null]) {
    expect(isSafeId(id)).toBe(false);
  }
});
