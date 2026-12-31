import { describe, expect, test } from "vitest";
import { render, screen, within } from "@/lib/test-utils";
import type { ReviewSummary } from "@/lib/types";
import { ReviewsSummary } from "./reviews-summary";

const summary: ReviewSummary = {
  count: 10,
  average: 4.6,
  distribution: [
    { stars: 5, count: 7 },
    { stars: 4, count: 2 },
    { stars: 3, count: 1 },
    { stars: 2, count: 0 },
    { stars: 1, count: 0 },
  ],
  categories: { cleanliness: 4.9, accuracy: 4.75, checkIn: 5, communication: 4.8, location: 4.6, value: 4.25 },
  mentions: [
    { topic: "Quiet", count: 4 },
    { topic: "Location", count: 3 },
  ],
};

describe("ReviewsSummary", () => {
  test("shows how many reviews gave each number of stars", () => {
    render(<ReviewsSummary summary={summary} />);

    const ratings = screen.getByRole("list", { name: "Overall rating" });
    expect(
      within(ratings)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      "5 stars: 7 of 10 reviews",
      "4 stars: 2 of 10 reviews",
      "3 stars: 1 of 10 reviews",
      "2 stars: 0 of 10 reviews",
      "1 star: 0 of 10 reviews",
    ]);
  });

  test("shows each category's average to one decimal", () => {
    render(<ReviewsSummary summary={summary} />);

    const categories = screen.getByRole("list", { name: "Ratings by category" });
    expect(
      within(categories)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Cleanliness4.9", "Accuracy4.8", "Check-in5.0", "Communication4.8", "Location4.6", "Value4.3"]);
  });

  test("each category is an icon and its score, its name a tooltip on hover or focus", () => {
    render(<ReviewsSummary summary={summary} />);

    const item = within(screen.getByRole("list", { name: "Ratings by category" })).getAllByRole("listitem")[0];
    const name = within(item).getByText("Cleanliness");
    expect(item).toHaveAttribute("tabindex", "0");
    expect(name).toHaveAttribute("role", "tooltip");
    expect(name.className).toContain("opacity-0");
    expect(name.className).toContain("group-hover:opacity-100");
    expect(name.className).toContain("group-focus-visible:opacity-100");
  });

  test("lists what guests mention, the most first", () => {
    render(<ReviewsSummary summary={summary} />);

    expect(
      within(screen.getByRole("list", { name: "Guests mention" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Quiet 4 reviews", "Location 3 reviews"]);
  });

  test("leaves out what a subject's reviews don't have", () => {
    render(<ReviewsSummary summary={{ ...summary, categories: null, mentions: [] }} />);

    expect(screen.queryByRole("list", { name: "Ratings by category" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Guests mention" })).not.toBeInTheDocument();
  });
});
