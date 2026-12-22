import { expect, test } from "vitest";
import { formatDateRange, nightsBetween, toIsoDate } from "./dates";

test("toIsoDate uses the local calendar day", () => {
  expect(toIsoDate(new Date(2026, 2, 5))).toBe("2026-03-05");
  expect(toIsoDate(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
});

test("formatDateRange shows both dates in words", () => {
  expect(formatDateRange("2026-03-05", "2026-03-08")).toBe("Mar 5, 2026 – Mar 8, 2026");
});

test("nightsBetween counts whole nights, and 0 when check-out isn't after check-in", () => {
  expect(nightsBetween(new Date(2026, 5, 1), new Date(2026, 5, 6))).toBe(5);
  expect(nightsBetween(new Date(2026, 5, 6), new Date(2026, 5, 6))).toBe(0);
});
