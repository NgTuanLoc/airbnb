import { expect, test } from "vitest";
import { change, changeNote, formatBucket, formatCount, formatMoney } from "./format";

test("changes are percentages, or the difference against zero", () => {
  expect(change(110, 100, "count")).toEqual({ text: "10%", direction: "up" });
  expect(change(90, 100, "count")).toEqual({ text: "10%", direction: "down" });
  expect(change(1001, 1000, "count")).toEqual({ text: "0%", direction: "flat" });
  expect(change(4, 0, "count")).toEqual({ text: "4", direction: "up" });
  expect(change(812, 0, "money")).toEqual({ text: "$812", direction: "up" });
  expect(change(0, 0, "money")).toEqual({ text: "0%", direction: "flat" });
});

test("money is compact past 10,000", () => {
  expect(formatMoney(9999, { compact: true })).toBe("$9,999");
  expect(formatMoney(5785.2, { compact: true })).toBe("$5,785");
  expect(formatMoney(48210, { compact: true })).toBe("$48.2K");
  expect(formatMoney(1_250_000, { compact: true })).toBe("$1.3M");
  expect(formatMoney(5785.2)).toBe("$5,785.20");
  expect(formatMoney(3652, { cents: true })).toBe("$3,652.00");
  expect(formatCount(1284, { compact: true })).toBe("1,284");
  expect(formatCount(12_900, { compact: true })).toBe("12.9K");
});

test("a bucket reads as its calendar date, whatever the zone", () => {
  expect(formatBucket("2026-12-21", "day")).toBe("21 Dec");
  expect(formatBucket("2026-12-01", "month")).toBe("Dec 2026");
  // Under a column, where the readout says the year.
  expect(formatBucket("2026-12-01", "month", { short: true })).toBe("Dec");
  expect(formatBucket("2026-12-21", "week", { short: true })).toBe("21 Dec");
});

test("a change reads as more, less or the same as what it is compared with", () => {
  expect(changeNote({ text: "20%", direction: "up" }, "the 30 days before")).toBe("20% more than the 30 days before");
  expect(changeNote({ text: "$812", direction: "down" }, "November")).toBe("$812 less than November");
  expect(changeNote({ text: "0%", direction: "flat" }, "November")).toBe("The same as November");
});
