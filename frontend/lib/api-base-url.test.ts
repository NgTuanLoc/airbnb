// @vitest-environment node
import { connection } from "next/server";
import { afterEach, expect, test, vi } from "vitest";
import { apiBaseUrl, apiUrl } from "./api-base-url";

afterEach(() => vi.unstubAllEnvs());

test("is API_HTTP, read on every call", () => {
  vi.stubEnv("API_HTTP", "http://localhost:5000");
  expect(apiBaseUrl()).toBe("http://localhost:5000");
  vi.stubEnv("API_HTTP", "http://api:8080");
  expect(apiBaseUrl()).toBe("http://api:8080");
});

test("is empty without API_HTTP: a prerender has none, and stops before it's used", () => {
  vi.stubEnv("API_HTTP", "");
  expect(apiBaseUrl()).toBe("");
});

test("apiUrl waits for a request, then puts the path on the API", async () => {
  vi.mocked(connection).mockClear();

  await expect(apiUrl("/api/listings?city=aspen", "http://api:8080")).resolves.toEqual(new URL("http://api:8080/api/listings?city=aspen"));
  expect(connection).toHaveBeenCalledOnce();
});

test("apiUrl refuses a request without the API's address", async () => {
  await expect(apiUrl("/api/listings", "")).rejects.toThrow("API_HTTP must be the backend's base URL");
});
