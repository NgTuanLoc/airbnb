import { describe, expect, test } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { ReviewsGrid, ReviewsSection } from "./reviews-grid";
import type { Review } from "@/lib/types";

const reviews: Review[] = [
  { id: "r1", listingId: "l1", authorName: "Sarah", authorAvatar: "/s.jpg", date: "March 2026", rating: 5, body: "Lovely stay." },
  { id: "r2", listingId: "l1", authorName: "David", authorAvatar: "/d.jpg", date: "Feb 2026", rating: 4, body: "Great place." },
];

const many = (count: number): Review[] => Array.from({ length: count }, (_, i) => ({ ...reviews[0], id: `r${i}`, body: `Review ${i}` }));

describe("ReviewsGrid", () => {
  test("renders a card per review with its author, stars and whole text", () => {
    render(<ReviewsGrid reviews={reviews} />);
    expect(screen.getByText("Sarah")).toBeInTheDocument();
    expect(screen.getByText("Lovely stay.").className).not.toContain("line-clamp");
    expect(screen.getByText("David")).toBeInTheDocument();
    expect(screen.getByText("Rated 5 out of 5")).toBeInTheDocument();
    expect(screen.getByText("Rated 4 out of 5")).toBeInTheDocument();
  });

  test("shows six reviews and folds the rest behind a button", () => {
    const { container } = render(<ReviewsGrid reviews={many(8)} />);

    const rest = container.querySelector("details")!;
    expect(rest.open).toBe(false);
    expect(within(rest).getByText("Show all 8 reviews")).toBeInTheDocument();
    expect(rest.querySelectorAll("article")).toHaveLength(2);
    expect(container.querySelectorAll("article")).toHaveLength(8);
  });

  test("six reviews or fewer need no button", () => {
    const { container } = render(<ReviewsGrid reviews={many(6)} />);
    expect(container.querySelector("details")).toBeNull();
  });
});

describe("ReviewsSection", () => {
  test("sums the reviews up, then lists them", () => {
    render(<ReviewsSection rating={4.5} reviewCount={2} isGuestFavorite reviews={reviews} />);
    expect(screen.getByLabelText("Rated 4.5 out of 5")).toBeInTheDocument();
    expect(screen.getByText("Guest favorite · 2 reviews")).toBeInTheDocument();
    expect(screen.getByText("Great place.")).toBeInTheDocument();
  });

  test("a single review is one review", () => {
    render(<ReviewsSection rating={5} reviewCount={1} reviews={many(1)} />);
    expect(screen.getByText("1 review")).toBeInTheDocument();
  });

  test("says New instead of a 0.00 rating when there are none", () => {
    render(<ReviewsSection rating={0} reviewCount={0} reviews={[]} />);
    expect(screen.getByText("New · No reviews yet")).toBeInTheDocument();
    expect(screen.queryByText("0.00")).not.toBeInTheDocument();
  });
});
