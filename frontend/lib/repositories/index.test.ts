// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { cities } from "@/lib/test/fixtures/cities";
import { getRepositories } from "./index";

// The real module: vitest.setup.ts gives every other test the in-memory fakes.
vi.unmock("@/lib/repositories");

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("reads the API at API_HTTP", async () => {
  vi.stubEnv("API_HTTP", "http://backend.test");
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data: cities }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);

  expect(await getRepositories().cities.findAll()).toEqual(cities);
  expect(String(fetchMock.mock.calls[0][0])).toBe("http://backend.test/api/cities");
});

test("a host listing is the API's like any other", async () => {
  vi.stubEnv("API_HTTP", "http://backend.test");
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: false, error: "Listing 'hl-1' was not found" }), { status: 404 }));
  vi.stubGlobal("fetch", fetchMock);

  expect(await getRepositories().listings.findById("hl-1")).toBeNull();
  expect(String(fetchMock.mock.calls[0][0])).toBe("http://backend.test/api/listings/hl-1");
});

test("a call without API_HTTP fails, naming it (the build has none, and makes no call)", async () => {
  vi.stubEnv("API_HTTP", "");
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);

  await expect(getRepositories().cities.findAll()).rejects.toThrow("API_HTTP must be the backend's base URL");
  expect(fetchMock).not.toHaveBeenCalled();
});
