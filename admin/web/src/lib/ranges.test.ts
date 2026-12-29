import { afterEach, expect, test, vi } from "vitest";
import { rangeOf } from "./ranges";

afterEach(() => {
  vi.unstubAllEnvs();
});

test("ranges end today in the browser's zone and the previous one sits just before", () => {
  // New York, two days after the clocks went back (1 November 2026): local midnight is 04:00 UTC before, 05:00 after.
  vi.stubEnv("TZ", "America/New_York");
  const now = new Date("2026-11-03T15:00:00Z");

  expect(rangeOf("7d", now)).toEqual({
    from: new Date("2026-10-28T04:00:00Z"),
    to: new Date("2026-11-04T05:00:00Z"),
    interval: "day",
    previous: { from: new Date("2026-10-21T04:00:00Z"), to: new Date("2026-10-28T04:00:00Z") },
  });
  expect(rangeOf("30d", now)).toMatchObject({ from: new Date("2026-10-05T04:00:00Z"), interval: "day" });
  expect(rangeOf("90d", now)).toMatchObject({ from: new Date("2026-08-06T04:00:00Z"), interval: "week" });
  expect(rangeOf("12m", now)).toEqual({
    from: new Date("2025-12-01T05:00:00Z"),
    to: new Date("2026-12-01T05:00:00Z"),
    interval: "month",
    previous: { from: new Date("2024-12-01T05:00:00Z"), to: new Date("2025-12-01T05:00:00Z") },
  });
});
