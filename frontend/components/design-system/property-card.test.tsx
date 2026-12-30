import { describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen, userEvent } from "@/lib/test-utils";
import { PropertyCard } from "./property-card";
import type { Listing } from "@/lib/types";
import { LISTING_DEFAULTS } from "@/lib/test/fixtures/listings";

const listing: Listing = {
  ...LISTING_DEFAULTS,
  id: "1",
  title: "Cozy cabin",
  location: { city: "Aspen", country: "USA", lat: 39, lng: -106 },
  photos: ["https://example.com/p.jpg"],
  pricePerNight: 220,
  rating: 4.92,
  reviewCount: 88,
  isGuestFavorite: true,
  hostId: "h1",
  category: "Cabins",
  description: "A cozy cabin in the mountains.",
  propertyType: "Entire cabin",
  maxGuests: 4,
  bedrooms: 2,
  beds: 2,
  baths: 1,
  amenities: ["Wifi", "Kitchen"],
};

describe("PropertyCard", () => {
  test("shows title, price and rating", () => {
    render(<PropertyCard listing={listing} />);
    expect(screen.getByText("Cozy cabin")).toBeInTheDocument();
    expect(screen.getByText(/\$220/)).toBeInTheDocument();
    expect(screen.getByText("4.92")).toBeInTheDocument();
  });

  test("shows the guest favorite badge when flagged", () => {
    render(<PropertyCard listing={listing} />);
    expect(screen.getByText("Guest favorite")).toBeInTheDocument();
  });

  test("shows no heart without a save handler", () => {
    render(<PropertyCard listing={listing} />);
    expect(screen.queryByRole("button", { name: /wishlist/i })).not.toBeInTheDocument();
  });

  test("the heart calls onToggleSave", async () => {
    const onToggleSave = vi.fn();
    render(<PropertyCard listing={listing} saved={false} onToggleSave={onToggleSave} />);
    await userEvent.click(screen.getByRole("button", { name: "Save to wishlist" }));
    expect(onToggleSave).toHaveBeenCalledOnce();
  });

  test("a saved listing shows the filled rausch heart", () => {
    render(<PropertyCard listing={listing} saved onToggleSave={() => {}} />);
    const heart = screen.getByRole("button", { name: "Remove from wishlist" });
    expect(heart.querySelector("svg")).toHaveAttribute("fill", "var(--color-rausch)");
  });

  test("the heart has a 56px hit area around its visual icon", () => {
    render(<PropertyCard listing={listing} saved onToggleSave={() => {}} />);
    expect(screen.getByRole("button", { name: "Remove from wishlist" }).className).toContain("size-14");
  });

  test("the photo zooms on hover without resizing the card", () => {
    render(<PropertyCard listing={listing} />);
    const img = screen.getByRole("img", { name: listing.title });
    expect(img.className).toContain("group-hover:scale-105");
    expect(img.className).toContain("transition-transform");
  });

  test("the photo's frame is grey until the photo loads", () => {
    render(<PropertyCard listing={listing} />);
    const frame = screen.getByRole("img", { name: listing.title }).parentElement as HTMLElement;
    expect(frame.className).toContain("bg-surface-strong");
  });

  test("a listing without reviews shows New instead of a rating", () => {
    render(<PropertyCard listing={{ ...listing, rating: 0, reviewCount: 0 }} />);
    expect(screen.getByText("New")).toBeInTheDocument();
    expect(screen.queryByText("0.00")).not.toBeInTheDocument();
  });

  test("renders a placeholder instead of crashing when a listing has no photos", () => {
    render(<PropertyCard listing={{ ...listing, photos: [] }} />);
    expect(screen.getByTestId("photo-placeholder").className).toContain("bg-surface-strong");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});

test("links to the listing detail page", () => {
  const listing: Listing = {
    ...LISTING_DEFAULTS,
    id: "l1", title: "Cozy cabin", location: { city: "Aspen", country: "USA", lat: 0, lng: 0 },
    photos: ["/a.jpg"], pricePerNight: 220, rating: 4.92, reviewCount: 88,
    isGuestFavorite: false, hostId: "h1", category: "Cabins",
    description: "x", propertyType: "Entire cabin", maxGuests: 2, bedrooms: 1, beds: 1, baths: 1, amenities: ["Wifi"],
  };
  render(<PropertyCard listing={listing} />);
  expect(screen.getByRole("link", { name: /cozy cabin/i })).toHaveAttribute("href", "/rooms/l1");
});

describe("PropertyCard photos", () => {
  const several: Listing = { ...listing, photos: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"] };
  const track = () => screen.getByTestId("photo-track");
  const swipe = (fromX: number, toX: number, dy = 0) => {
    fireEvent.touchStart(track(), { touches: [{ clientX: fromX, clientY: 100 }] });
    fireEvent.touchMove(track(), { touches: [{ clientX: toX, clientY: 100 + dy }] });
    fireEvent.touchEnd(track(), { changedTouches: [{ clientX: toX, clientY: 100 + dy }] });
  };

  test("the arrows move through the photos, each hidden at its end", async () => {
    render(<PropertyCard listing={several} />);
    const previous = screen.getByRole("button", { name: "Previous photo" });
    const next = screen.getByRole("button", { name: "Next photo" });
    expect(previous.className).toContain("invisible");
    await userEvent.click(next);
    expect(track().style.transform).toBe("translateX(-100%)");
    await userEvent.click(next);
    expect(next.className).toContain("invisible");
    await userEvent.click(previous);
    expect(track().style.transform).toBe("translateX(-100%)");
  });

  test("the arrows are for a mouse: kept out of the tab order and off touch screens", () => {
    render(<PropertyCard listing={several} />);
    const next = screen.getByRole("button", { name: "Next photo" });
    expect(next).toHaveAttribute("tabindex", "-1");
    expect(next.parentElement?.className).toContain("pointer-fine:flex");
  });

  test("a dot shows which photo is on screen", async () => {
    render(<PropertyCard listing={several} />);
    const dots = screen.getAllByTestId("photo-dot");
    expect(dots).toHaveLength(3);
    await userEvent.click(screen.getByRole("button", { name: "Next photo" }));
    expect(dots[1].className).toContain("opacity-100");
    expect(dots[0].className).toContain("opacity-60");
  });

  test("only the next photo loads ahead: once the guest shows interest, then one more per turn", async () => {
    const { container } = render(<PropertyCard listing={several} />);
    expect(container.querySelectorAll("img")).toHaveLength(1);
    fireEvent.pointerEnter(screen.getByRole("article"));
    expect(container.querySelectorAll("img")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Next photo" }));
    expect(container.querySelectorAll("img")).toHaveLength(3);
  });

  test("swiping left shows the next photo, swiping right the one before", () => {
    render(<PropertyCard listing={several} />);
    swipe(200, 120);
    expect(track().style.transform).toBe("translateX(-100%)");
    swipe(120, 200);
    expect(track().style.transform).toBe("translateX(0%)");
  });

  test("a short or mostly up-and-down swipe keeps the photo", () => {
    render(<PropertyCard listing={several} />);
    swipe(200, 180);
    swipe(200, 140, 120);
    expect(track().style.transform).toBe("translateX(0%)");
  });

  test("a single photo has no arrows or dots", () => {
    render(<PropertyCard listing={listing} />);
    expect(screen.queryByRole("button", { name: "Next photo" })).not.toBeInTheDocument();
    expect(screen.queryAllByTestId("photo-dot")).toHaveLength(0);
  });
});
