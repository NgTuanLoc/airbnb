import { describe, expect, test } from "vitest";
import { isReviewable } from "./window";

const stay = (status: "confirmed" | "pending" | "cancelled" | "declined" = "confirmed") => ({
  status,
  checkOut: "2030-05-10",
});

describe("isReviewable", () => {
  test.each([
    ["2030-05-09", false],
    ["2030-05-10", true],
    ["2030-05-24", true],
    ["2030-05-25", false],
  ])("a stay that checks out on May 10, on %s: %s", (today, expected) => {
    expect(isReviewable(stay(), today)).toBe(expected);
  });

  test.each(["pending", "cancelled", "declined"] as const)("a %s stay can't be reviewed", (status) => {
    expect(isReviewable(stay(status), "2030-05-11")).toBe(false);
  });

  test("the window crosses months and years", () => {
    expect(isReviewable({ status: "confirmed", checkOut: "2030-12-25" }, "2031-01-08")).toBe(true);
    expect(isReviewable({ status: "confirmed", checkOut: "2030-12-25" }, "2031-01-09")).toBe(false);
  });
});
