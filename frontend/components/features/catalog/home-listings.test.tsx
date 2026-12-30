import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, render, screen, userEvent, waitFor } from "@/lib/test-utils";
import { HomeListings } from "./home-listings";
import * as api from "@/lib/api-client/listings";
import type { ListingPage } from "@/lib/repositories/listing-repository";
import type { Listing } from "@/lib/types";
import { LISTING_DEFAULTS } from "@/lib/test/fixtures/listings";

const make = (id: string, category: string, title: string): Listing => ({
  ...LISTING_DEFAULTS,
  id, title, location: { city: "Aspen", country: "USA", lat: 39, lng: -106 },
  photos: ["https://example.com/p.jpg"], pricePerNight: 200, rating: 4.9, reviewCount: 10,
  isGuestFavorite: false, hostId: "h1", category,
  description: "A lovely place to stay.",
  propertyType: "Entire home",
  maxGuests: 4,
  bedrooms: 2,
  beds: 2,
  baths: 1,
  amenities: ["Wifi", "Kitchen"],
});

/** `count` cabins numbered from `from`, out of `total`. */
const cabins = (from: number, count: number, total: number): ListingPage => ({
  listings: Array.from({ length: count }, (_, i) => make(`l${from + i}`, "Cabins", `Cabin ${from + i}`)),
  total,
});

// jsdom has no IntersectionObserver. This one keeps what is watched, and scrollToTheEnd brings it all into view.
type Seen = (entries: Pick<IntersectionObserverEntry, "isIntersecting">[]) => void;
const watching = new Set<Seen>();

class FakeIntersectionObserver {
  private readonly seen: Seen;
  constructor(seen: Seen) {
    this.seen = seen;
  }
  observe() {
    watching.add(this.seen);
  }
  disconnect() {
    watching.delete(this.seen);
  }
}

function scrollToTheEnd() {
  act(() => {
    for (const seen of watching) seen([{ isIntersecting: true }]);
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
  watching.clear();
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
});

afterEach(() => vi.unstubAllGlobals());

describe("HomeListings", () => {
  test("renders listings from the default (All) query", async () => {
    vi.spyOn(api, "fetchListings").mockResolvedValue({ listings: [make("l1", "Cabins", "Cozy cabin")], total: 1 });
    render(<HomeListings />);
    expect(await screen.findByText("Cozy cabin")).toBeInTheDocument();
  });

  test("selecting a category asks for its first page", async () => {
    const spy = vi.spyOn(api, "fetchListings").mockResolvedValue({ listings: [make("l1", "Cabins", "Cozy cabin")], total: 1 });
    render(<HomeListings />);
    await screen.findByText("Cozy cabin");
    await userEvent.click(screen.getByRole("button", { name: "Beachfront" }));
    await waitFor(() => expect(spy).toHaveBeenCalledWith("Beachfront", 1, 24));
  });

  test("loads the next 24 places as the end of the grid comes into view, until there are no more", async () => {
    const spy = vi.spyOn(api, "fetchListings").mockResolvedValueOnce(cabins(0, 24, 30)).mockResolvedValueOnce(cabins(24, 6, 30));
    render(<HomeListings />);
    expect(await screen.findAllByRole("article")).toHaveLength(24);
    expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();

    scrollToTheEnd();

    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(30), { timeout: 3000 });
    expect(spy).toHaveBeenLastCalledWith("All", 2, 24);
    expect(watching.size).toBe(0);
    // The places that came by scrolling rise into place; the first page's were simply there.
    const rising = screen.getAllByRole("article").map((card) => card.classList.contains("rise-in"));
    expect(rising).toEqual([...Array<boolean>(24).fill(false), ...Array<boolean>(6).fill(true)]);
  });

  test("a row of placeholders stands in for the next places while they load, and screen readers hear so", async () => {
    let finish: (page: ListingPage) => void = () => {};
    vi.spyOn(api, "fetchListings")
      .mockResolvedValueOnce(cabins(0, 24, 30))
      .mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    render(<HomeListings />);
    await screen.findAllByRole("article");

    scrollToTheEnd();

    expect(await screen.findAllByTestId("property-skeleton")).toHaveLength(4);
    expect(screen.getByRole("status")).toHaveTextContent("Loading more places");
    act(() => finish(cabins(24, 6, 30)));
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(30), { timeout: 3000 });
    expect(screen.queryByTestId("property-skeleton")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  test("a next page that fails says so, without asking again until Try again", async () => {
    const spy = vi
      .spyOn(api, "fetchListings")
      .mockResolvedValueOnce(cabins(0, 24, 30))
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce(cabins(24, 6, 30));
    render(<HomeListings />);
    await screen.findAllByRole("article");

    scrollToTheEnd();

    expect(await screen.findByText("Couldn't load more places.")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(24);
    expect(watching.size).toBe(0);

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    // While it asks again, the loading row stands where the message was.
    expect(await screen.findAllByTestId("property-skeleton")).toHaveLength(4);
    expect(screen.queryByText("Couldn't load more places.")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(30), { timeout: 3000 });
    expect(screen.queryByText("Couldn't load more places.")).not.toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(3);
  });

  test("shows an error message when the query fails", async () => {
    vi.spyOn(api, "fetchListings").mockRejectedValue(new Error("boom"));
    render(<HomeListings />);
    expect(await screen.findByText(/something went wrong/i)).toBeInTheDocument();
  });
});
