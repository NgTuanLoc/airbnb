// @vitest-environment node
import { logs } from "@opentelemetry/api";
import { afterEach, describe, expect, test, vi } from "vitest";
import { logError, recordError } from "./log";

function captureLogs() {
  const emit = vi.fn();
  vi.spyOn(logs, "getLogger").mockReturnValue({ emit, enabled: () => true } as unknown as ReturnType<typeof logs.getLogger>);
  return emit;
}

afterEach(() => vi.restoreAllMocks());

describe("logError", () => {
  test("prints the error and sends it to the dashboard as an error log", () => {
    const emit = captureLogs();
    const printed = vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = new TypeError("connect ECONNREFUSED");

    logError("Reading the session failed", failure);

    expect(printed).toHaveBeenCalledWith("Reading the session failed", failure);
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({
        severityText: "ERROR",
        body: "Reading the session failed",
        attributes: {
          "exception.type": "TypeError",
          "exception.message": "connect ECONNREFUSED",
          "exception.stacktrace": failure.stack,
        },
      }),
    );
  });

  test("takes a message alone", () => {
    const emit = captureLogs();
    const printed = vi.spyOn(console, "error").mockImplementation(() => {});

    logError("The event stream answered 503");

    expect(printed).toHaveBeenCalledWith("The event stream answered 503");
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({ body: "The event stream answered 503", attributes: {} }));
  });
});

test("recordError sends without printing, whatever was thrown", () => {
  const emit = captureLogs();
  const printed = vi.spyOn(console, "error").mockImplementation(() => {});

  recordError("GET /rooms/l1 failed", "just a string");

  expect(printed).not.toHaveBeenCalled();
  expect(emit).toHaveBeenCalledWith(expect.objectContaining({ attributes: { "exception.message": "just a string" } }));
});
