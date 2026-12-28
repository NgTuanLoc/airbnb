import { expect, test } from "vitest";
import { axisTop } from "./scale";

test("the axis tops out at four round steps over the highest value", () => {
  expect(axisTop(1_950_000, false)).toBe(2_000_000);
  expect(axisTop(48_200, false)).toBe(60_000);
  expect(axisTop(4_150, false)).toBe(6_000);
  expect(axisTop(12, true)).toBe(12);
  expect(axisTop(7, true)).toBe(8);
});

test("whole numbers keep whole steps, and an empty chart still has an axis", () => {
  expect(axisTop(1, true)).toBe(4);
  expect(axisTop(0, true)).toBe(4);
  expect(axisTop(0, false)).toBe(4);
});
