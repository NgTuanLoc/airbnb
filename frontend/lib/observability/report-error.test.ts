import { afterEach, beforeEach, expect, test, vi } from "vitest";

const fetchMock = vi.fn();
let reportError: typeof import("./report-error").reportError;

beforeEach(async () => {
  vi.resetModules();
  fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
  window.history.replaceState(null, "", "/rooms/l1?token=secret");
  ({ reportError } = await import("./report-error"));
});

afterEach(() => vi.unstubAllGlobals());

const sent = (call = 0) => JSON.parse(fetchMock.mock.calls[call][1].body);

test("sends the error with its page, but not the page's query", () => {
  const error = new Error("boom");

  reportError(error);

  expect(fetchMock).toHaveBeenCalledWith("/api/client-errors", expect.objectContaining({ method: "POST", keepalive: true }));
  expect(sent()).toEqual({ message: "Error: boom", stack: error.stack, path: "/rooms/l1" });
});

test("takes anything that was thrown", () => {
  reportError("just a string");
  expect(sent()).toEqual({ message: "just a string", path: "/rooms/l1" });
});

test("cuts long messages and stacks to what the route accepts", () => {
  const error = new Error("m".repeat(5000));
  error.stack = "s".repeat(50_000);
  reportError(error);
  expect(sent().message).toHaveLength(1000);
  expect(sent().stack).toHaveLength(4000);
});

test("sends the same error once, and at most 10 a visit", () => {
  const again = new Error("again");
  reportError(again);
  reportError(again);
  expect(fetchMock).toHaveBeenCalledTimes(1);

  for (let i = 0; i < 20; i++) reportError(`error ${i}`);
  expect(fetchMock).toHaveBeenCalledTimes(10);
});

test("leaves out server errors: the server logged those itself", () => {
  reportError(Object.assign(new Error("An error occurred in the Server Components render"), { digest: "123" }));
  expect(fetchMock).not.toHaveBeenCalled();
});

test("a failing report is ignored", async () => {
  fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
  expect(() => reportError(new Error("boom"))).not.toThrow();
  await Promise.resolve();
});
