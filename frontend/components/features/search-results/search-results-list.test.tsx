import { describe, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { SearchResultsList } from "./search-results-list";
import type { Listing } from "@/lib/types";
import { LISTING_DEFAULTS } from "@/lib/test/fixtures/listings";

function make(id: string): Listing {
  return {
    ...LISTING_DEFAULTS,
    id,
    title: `Listing ${id}`,
    location: { city: "Aspen", country: "USA", lat: 39.1, lng: -106.8 },
    photos: ["/a.jpg"],
    pricePerNight: 220,
    rating: 4.9,
    reviewCount: 10,
    isGuestFavorite: false,
    hostId: "h1",
    category: "Cabins",
    description: "x",
    propertyType: "Entire cabin",
    maxGuests: 4,
    bedrooms: 2,
    beds: 2,
    baths: 1,
    amenities: ["Wifi"],
  };
}

describe("SearchResultsList", () => {
  test("shows a count heading and one card per listing", () => {
    render(<SearchResultsList listings={[make("l1"), make("l2")]} location="Aspen" />);
    expect(screen.getByRole("heading", { name: /2 stays in aspen/i })).toBeInTheDocument();
    expect(screen.getByText("Listing l1")).toBeInTheDocument();
  });

  test("a single result is one stay", () => {
    render(<SearchResultsList listings={[make("l1")]} location="Aspen" />);
    expect(screen.getByRole("heading", { name: "1 stay in Aspen" })).toBeInTheDocument();
  });

  test("renders skeletons while loading", () => {
    render(<SearchResultsList listings={[]} isLoading location="Aspen" />);
    expect(screen.getAllByTestId("result-skeleton").length).toBeGreaterThan(0);
  });

  test("renders an empty state when there are no results", () => {
    render(<SearchResultsList listings={[]} location="Aspen" />);
    expect(screen.getByText(/no stays found/i)).toBeInTheDocument();
  });
});

describe("SearchResultsList links", () => {
  test("each place opens with the search's dates and guests", () => {
    render(<SearchResultsList listings={[make("l1")]} location="Aspen" stayQuery="checkIn=2027-01-03&checkOut=2027-01-08&adults=2" />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/rooms/l1?checkIn=2027-01-03&checkOut=2027-01-08&adults=2");
  });

  test("a search without dates or guests links the plain page", () => {
    render(<SearchResultsList listings={[make("l1")]} location="Aspen" />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/rooms/l1");
  });
});
