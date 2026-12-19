// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const log = vi.hoisted(() => ({ logError: vi.fn(), recordError: vi.fn() }));
vi.mock("@/lib/observability/log", () => log);

let POST: typeof import("./route").POST;

beforeEach(async () => {
  vi.resetModules();
  log.logError.mockReset();
  ({ POST } = await import("./route"));
});

afterEach(() => vi.useRealTimers());

const post = (body: unknown, headers: Record<string, string> = {}) => {
  const text = JSON.stringify(body);
  return POST(
    new Request("http://localhost/api/client-errors", {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": String(text.length), ...headers },
      body: text,
    }),
  );
};

test("logs a browser's error with its page", async () => {
  const response = await post({ message: "TypeError: x is undefined", stack: "at a.js:1", path: "/rooms/l1" });

  expect(response.status).toBe(204);
  expect(log.logError).toHaveBeenCalledWith("Browser error on /rooms/l1", {
    message: "TypeError: x is undefined",
    stack: "at a.js:1",
  });
});

test.each([
  ["no message", { path: "/" }],
  ["a message that's too long", { message: "m".repeat(1001), path: "/" }],
  ["a path that isn't one", { message: "boom", path: "https://evil.test" }],
])("refuses %s", async (_, body) => {
  expect((await post(body)).status).toBe(400);
  expect(log.logError).not.toHaveBeenCalled();
});

test("refuses a big body before reading it", async () => {
  expect((await post({ message: "boom", path: "/" }, { "content-length": "100000" })).status).toBe(413);
  expect(log.logError).not.toHaveBeenCalled();
});

test("logs at most 60 a minute, so nobody can flood the log", async () => {
  vi.useFakeTimers();
  for (let i = 0; i < 60; i++) expect((await post({ message: `boom ${i}`, path: "/" })).status).toBe(204);
  expect((await post({ message: "one more", path: "/" })).status).toBe(429);
  expect(log.logError).toHaveBeenCalledTimes(60);

  vi.advanceTimersByTime(60_000);
  expect((await post({ message: "later", path: "/" })).status).toBe(204);
});
