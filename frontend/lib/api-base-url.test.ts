// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { apiBaseUrl } from "./api-base-url";

afterEach(() => vi.unstubAllEnvs());

test("is API_HTTP, read on every call", () => {
  vi.stubEnv("API_HTTP", "http://localhost:5000");
  expect(apiBaseUrl()).toBe("http://localhost:5000");
  vi.stubEnv("API_HTTP", "http://api:8080");
  expect(apiBaseUrl()).toBe("http://api:8080");
});

test("throws without API_HTTP", () => {
  vi.stubEnv("API_HTTP", "");
  expect(() => apiBaseUrl()).toThrow("API_HTTP must be the backend's base URL");
});
