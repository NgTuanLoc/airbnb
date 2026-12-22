import { afterEach, expect, test, vi } from "vitest";
import { fetchSession } from "./auth";

const user = { id: "u-ana@example.com", name: "ana", email: "ana@example.com" };

function mockFetch(body: unknown, ok = true) {
  return vi.fn().mockResolvedValue({ ok, json: async () => body } as Response);
}

afterEach(() => vi.unstubAllGlobals());

test("fetchSession returns the session user", async () => {
  vi.stubGlobal("fetch", mockFetch({ success: true, data: user }));
  await expect(fetchSession()).resolves.toEqual(user);
});
