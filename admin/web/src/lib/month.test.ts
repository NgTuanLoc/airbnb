import { expect, test } from "vitest";
import type { Totals } from "./income";
import { monthKpis, monthToDate } from "./month";

test("the month so far runs from the 1st to tonight's midnight, against the same days of the month before", () => {
  const month = monthToDate(new Date(2026, 11, 27, 15));

  expect(month.from).toEqual(new Date(2026, 11, 1));
  expect(month.to).toEqual(new Date(2026, 11, 28));
  expect(month.previous).toEqual({ from: new Date(2026, 10, 1), to: new Date(2026, 10, 28) });
  expect([month.name, month.days, month.previousDays]).toEqual(["December", "1–27 Dec", "1–27 Nov"]);
});

test("on the 31st, the month before stops at its own end; on the 1st, the month is one day", () => {
  const march = monthToDate(new Date(2027, 2, 31, 9));
  expect(march.previous).toEqual({ from: new Date(2027, 1, 1), to: new Date(2027, 2, 1) });
  expect(march.previousDays).toBe("1–28 Feb");

  expect(monthToDate(new Date(2027, 0, 1, 8)).days).toBe("1 Jan");
});

const totals = (
  grossBookings: number,
  serviceFees: number,
  confirmed: number,
  nights: number,
  cancelled: number,
): Totals => ({
  grossBookings,
  serviceFees,
  confirmedBookings: confirmed,
  nights,
  cancelledBookings: cancelled,
});
const DECEMBER = totals(48_210, 5_785.2, 37, 141, 3);
const NOVEMBER = totals(40_175, 5_021, 30, 150, 1);
const DAYS = { days: "1–27 Dec", previousDays: "1–27 Nov" };

test("the month's figures say how they compare with the same days of the month before", () => {
  expect(monthKpis(DECEMBER, NOVEMBER, DAYS)).toEqual([
    { label: "Booking value, 1–27 Dec", value: "$48.2K", note: "20% more than 1–27 Nov", tone: "better" },
    { label: "Platform fees", value: "$5,785", note: "12% of booking value" },
    { label: "Nights booked", value: "141", note: "9 fewer than 1–27 Nov", tone: "worse" },
    { label: "Average night", value: "$342", note: "$74 more than 1–27 Nov", tone: "better" },
    { label: "Cancelled bookings", value: "7.5%", note: "Up from 3.2%", tone: "worse" },
  ]);
});

test("with nothing booked the figures say so, and before the month before is read they stand alone", () => {
  const none = totals(0, 0, 0, 0, 0);
  expect(monthKpis(none, none, DAYS).map(({ value, note }) => [value, note])).toEqual([
    ["$0", "The same as 1–27 Nov"],
    ["$0", undefined],
    ["0", "The same as 1–27 Nov"],
    ["—", undefined],
    ["—", undefined],
  ]);
  expect(monthKpis(DECEMBER, undefined, DAYS).map(({ note }) => note)).toEqual([
    undefined,
    "12% of booking value",
    undefined,
    undefined,
    undefined,
  ]);
});
