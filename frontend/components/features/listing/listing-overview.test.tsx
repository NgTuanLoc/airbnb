import { describe, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { ListingOverview } from "./listing-overview";
import type { Listing } from "@/lib/types";
import { LISTING_DEFAULTS } from "@/lib/test/fixtures/listings";

const listing: Listing = {
  ...LISTING_DEFAULTS,
  id: "l1", title: "Cozy cabin in the pines",
  location: { city: "Aspen", country: "USA", lat: 39.19, lng: -106.82 },
  photos: ["/a.jpg"], pricePerNight: 220, rating: 4.92, reviewCount: 88,
  isGuestFavorite: true, hostId: "h1", category: "Cabins",
  description: "Warm cabin.", propertyType: "Entire cabin",
  maxGuests: 4, bedrooms: 2, beds: 3, baths: 1, amenities: ["Wifi"],
};

describe("ListingOverview", () => {
  test("renders the title as a heading", () => {
    render(<ListingOverview listing={listing} />);
    expect(screen.getByRole("heading", { level: 1, name: /cozy cabin in the pines/i })).toBeInTheDocument();
  });

  test("shows the specs line and rating summary", () => {
    render(<ListingOverview listing={listing} />);
    expect(screen.getByText(/entire cabin/i)).toBeInTheDocument();
    expect(screen.getByText(/4 guests/i)).toBeInTheDocument();
    expect(screen.getByText(/88 reviews/i)).toBeInTheDocument();
    expect(screen.getByText(/aspen, usa/i)).toBeInTheDocument();
  });

  test("renders an icon for each of the four stats", () => {
    const { container } = render(<ListingOverview listing={listing} />);
    expect(container.querySelectorAll("svg.lucide")).toHaveLength(4);
  });
});

test("a listing without reviews says New instead of a rating and review count", () => {
  render(<ListingOverview listing={{ ...listing, rating: 0, reviewCount: 0 }} />);
  expect(screen.getByText(/New/)).toBeInTheDocument();
  expect(screen.queryByText(/0 reviews/)).not.toBeInTheDocument();
});

test("a single review is one review", () => {
  render(<ListingOverview listing={{ ...listing, reviewCount: 1 }} />);
  expect(screen.getByText(/4\.92 · 1 review ·/)).toBeInTheDocument();
});

test("shows the views note when there is one, in the ink tokens", () => {
  const { rerender } = render(<ListingOverview listing={listing} />);
  expect(screen.queryByText(/in the past week/)).not.toBeInTheDocument();

  rerender(<ListingOverview listing={listing} viewsNote="48 views in the past week" />);
  const note = screen.getByText("48 views in the past week");
  expect(note.className).toContain("text-ink");
});

describe("ListingOverview actions", () => {
  test("shows the actions it's given beside the title", () => {
    render(<ListingOverview listing={listing} actions={<button type="button">Share</button>} />);
    const title = screen.getByRole("heading", { level: 1 });
    expect(title.parentElement).toContainElement(screen.getByRole("button", { name: "Share" }));
  });
});
