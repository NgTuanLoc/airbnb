import { describe, expect, test } from "vitest";
import { fireEvent, render, screen } from "@/lib/test-utils";
import { PropertyGrid } from "./property-grid";
import type { Listing } from "@/lib/types";
import { LISTING_DEFAULTS } from "@/lib/test/fixtures/listings";

const listing: Listing = {
  ...LISTING_DEFAULTS,
  id: "l1", title: "Cozy cabin", location: { city: "Aspen", country: "USA", lat: 39, lng: -106 },
  photos: ["https://example.com/p.jpg"], pricePerNight: 220, rating: 4.92, reviewCount: 88,
  isGuestFavorite: true, hostId: "h1", category: "Cabins",
  description: "A lovely place to stay.",
  propertyType: "Entire home",
  maxGuests: 4,
  bedrooms: 2,
  beds: 2,
  baths: 1,
  amenities: ["Wifi", "Kitchen"],
};

describe("PropertyGrid", () => {
  test("renders a card per listing", () => {
    render(<PropertyGrid listings={[listing]} />);
    expect(screen.getByText("Cozy cabin")).toBeInTheDocument();
  });

  test("shows skeletons while loading", () => {
    const { container } = render(<PropertyGrid listings={[]} isLoading />);
    expect(container.querySelectorAll('[data-testid="property-skeleton"]')).toHaveLength(8);
  });

  test("while more places load, a row of placeholders follows the cards: one on phones, two on tablets, four on desktops", () => {
    render(<PropertyGrid listings={[listing]} isLoadingMore />);
    const placeholders = screen.getAllByTestId("property-skeleton");
    expect(placeholders.map((placeholder) => placeholder.classList.contains("hidden"))).toEqual([false, true, true, true]);
    expect(placeholders[1].className).toContain("md:flex");
    expect(placeholders[2].className).toContain("lg:flex");
    expect(placeholders[3].className).toContain("lg:flex");
  });

  describe("pages after the first", () => {
    const places = Array.from({ length: 5 }, (_, i) => ({ ...listing, id: `l${i}`, title: `Cabin ${i}` }));
    const cards = () => screen.getAllByRole("article");

    test("their cards rise into place one after another, the first page's don't", () => {
      const { rerender } = render(<PropertyGrid listings={places.slice(0, 4)} pageSize={2} />);
      expect(cards().map((card) => card.classList.contains("rise-in"))).toEqual([false, false, true, true]);
      expect(cards().slice(2).map((card) => card.style.animationDelay)).toEqual(["0ms", "60ms"]);

      rerender(<PropertyGrid listings={places} pageSize={2} />);

      expect(cards()[4].classList.contains("rise-in")).toBe(true);
      expect(cards()[4].style.animationDelay).toBe("0ms");
    });

    test("a card that has risen stays put when the grid renders again", () => {
      const { rerender } = render(<PropertyGrid listings={places.slice(0, 3)} pageSize={2} />);
      fireEvent.animationEnd(cards()[2]);
      expect(cards()[2].classList.contains("rise-in")).toBe(false);

      rerender(<PropertyGrid listings={places} pageSize={2} />);

      expect(cards()[2].classList.contains("rise-in")).toBe(false);
    });
  });

  test("shows an empty state when there are no listings and not loading", () => {
    render(<PropertyGrid listings={[]} />);
    expect(screen.getByText(/no places/i)).toBeInTheDocument();
  });

  test("cards go 1-up on mobile, 2-up on tablet and 4-up on desktop", () => {
    const { container } = render(<PropertyGrid listings={[listing]} />);
    const firstGridElement = container.querySelector(".grid") as HTMLElement;
    expect(firstGridElement.className).toContain("grid-cols-1");
    expect(firstGridElement.className).toContain("md:grid-cols-2");
    expect(firstGridElement.className).toContain("lg:grid-cols-4");
    expect(firstGridElement.className).not.toContain("sm:grid-cols-2");
  });
});
