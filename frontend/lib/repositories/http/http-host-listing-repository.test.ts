// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: (name: string) => (name === "session" ? { value: "tok_abc" } : undefined) }),
}));

import { listings } from "@/lib/test/fixtures/listings";
import { hostListingInputSchema } from "@/lib/host/schemas";
import { validInput } from "@/lib/host/test-fixtures";
import { createHttpHostListingRepository } from "./http-host-listing-repository";

const BASE = "http://backend.test";
const repo = createHttpHostListingRepository(BASE);
const input = hostListingInputSchema.parse(validInput);
const listing = { ...listings[0], id: "hl-1", hostId: "u1", status: "listed", cityId: "aspen" };
const reply = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });
const okReply = (data: unknown, status = 200) => reply(status, { success: true, data });
const notFound = () => reply(404, { success: false, error: "Listing not found" });

let fetchSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  fetchSpy = vi.spyOn(globalThis, "fetch");
});
afterEach(() => vi.restoreAllMocks());

const call = (index = -1) => {
  const [url, init] = fetchSpy.mock.calls.at(index)!;
  const request = init as RequestInit;
  return { url: String(url), method: request.method, headers: request.headers, body: request.body ? JSON.parse(request.body as string) : undefined };
};

describe("createHttpHostListingRepository", () => {
  test("listForHost reads the signed-in host's own listings", async () => {
    fetchSpy.mockResolvedValueOnce(okReply([listing]));

    expect(await repo.listForHost("u1")).toEqual([listing]);
    expect(call()).toMatchObject({ url: `${BASE}/api/host/listings`, method: "GET", headers: { authorization: "Bearer tok_abc" } });
  });

  test("findById reads the host's own listing, with its address and instructions, and someone else's is null", async () => {
    const own = { ...listing, address: "Castle Creek Road, Aspen", checkInInstructions: "The lockbox is by the door." };
    fetchSpy.mockResolvedValueOnce(okReply(own)).mockResolvedValueOnce(notFound());

    expect(await repo.findById("hl-1")).toEqual(own);
    expect(call()).toMatchObject({ url: `${BASE}/api/host/listings/hl-1`, method: "GET", headers: { authorization: "Bearer tok_abc" } });
    expect(await repo.findById("hl-2")).toBeNull();
  });

  test("create posts the input: the API makes the listing, and the host's profile with the first one", async () => {
    fetchSpy.mockResolvedValueOnce(okReply(listing, 201));

    expect(await repo.create("u1", input)).toEqual(listing);
    expect(call()).toMatchObject({ url: `${BASE}/api/host/listings`, method: "POST", body: input, headers: { authorization: "Bearer tok_abc" } });
  });

  test("update and setStatus change the host's own listing, and someone else's is null", async () => {
    const unlisted = { ...listing, status: "unlisted" };
    fetchSpy
      .mockResolvedValueOnce(okReply(listing))
      .mockResolvedValueOnce(okReply(unlisted))
      .mockResolvedValueOnce(notFound())
      .mockResolvedValueOnce(notFound());

    expect(await repo.update("u1", "hl-1", input)).toEqual(listing);
    expect(call()).toMatchObject({ url: `${BASE}/api/host/listings/hl-1`, method: "PUT", body: input });
    expect(await repo.setStatus("u1", "hl-1", "unlisted")).toEqual(unlisted);
    expect(call()).toMatchObject({ url: `${BASE}/api/host/listings/hl-1/status`, method: "PATCH", body: { status: "unlisted" } });
    expect(await repo.update("u1", "hl-9", input)).toBeNull();
    expect(await repo.setStatus("u1", "hl-9", "listed")).toBeNull();
  });

  test("a listing the API refuses throws with its reason", async () => {
    fetchSpy.mockResolvedValueOnce(reply(400, { success: false, error: "Pick a city" }));

    await expect(repo.create("u1", input)).rejects.toThrow("POST /api/host/listings failed with 400: Pick a city");
  });
});
