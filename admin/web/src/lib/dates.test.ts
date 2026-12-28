import { expect, test } from "vitest";
import { addDays, calendarDate, nightsBetween } from "./dates";

test("a calendar date is the browser's local day", () => {
  expect(calendarDate(new Date(2026, 11, 28, 23, 30))).toBe("2026-12-28");
  expect(calendarDate(new Date(2027, 0, 5, 0, 5))).toBe("2027-01-05");
});

test("days are added on the calendar, across months and years", () => {
  expect(addDays("2026-12-28", 4)).toBe("2027-01-01");
  expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
});

test("the nights between two calendar dates", () => {
  expect(nightsBetween("2026-12-28", "2027-01-04")).toBe(7);
  expect(nightsBetween("2026-12-28", "2026-12-28")).toBe(0);
});
