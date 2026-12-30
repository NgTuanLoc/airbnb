import { describe, expect, test } from "vitest";
import { reviewInputSchema, toReviewInput } from "./schemas";

const form = (entries: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) data.set(name, value);
  return data;
};
const rated = {
  rating: "5",
  cleanliness: "4",
  accuracy: "5",
  checkIn: "3",
  communication: "5",
  location: "4",
  value: "2",
};

describe("toReviewInput", () => {
  test("reads the stars and the text of the form", () => {
    expect(toReviewInput("bk_1", form({ ...rated, body: "Lovely." }))).toEqual({
      bookingId: "bk_1",
      rating: 5,
      cleanliness: 4,
      accuracy: 5,
      checkIn: 3,
      communication: 5,
      location: 4,
      value: 2,
      body: "Lovely.",
    });
  });

  test("a category left unrated is 0, which the schema refuses by name", () => {
    const unrated = form({ ...rated, body: "Lovely." });
    unrated.delete("cleanliness");
    const result = reviewInputSchema.safeParse(toReviewInput("bk_1", unrated));
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe("Rate the cleanliness");
  });
});

describe("reviewInputSchema", () => {
  const input = { ...toReviewInput("bk_1", form({ ...rated, body: "Lovely." })) };

  test("trims the text", () => {
    expect(reviewInputSchema.parse({ ...input, body: "  Lovely.  " }).body).toBe("Lovely.");
  });

  test.each([
    [{ rating: 0 }, "Rate your stay"],
    [{ value: 6 }, "Rate the value"],
    [{ body: "   " }, "Tell future guests about your stay"],
    [{ body: "b".repeat(1001) }, "Keep it under 1,000 characters"],
  ])("refuses %o: %s", (change, message) => {
    expect(reviewInputSchema.safeParse({ ...input, ...change }).error?.issues[0].message).toBe(message);
  });
});
