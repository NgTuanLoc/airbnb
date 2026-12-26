import { afterEach, describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@/lib/test-utils";
import { listings } from "@/lib/test/fixtures/listings";

const hearts = vi.hoisted(() => ({ value: null as null | { savedIds: Set<string>; toggle: (listing: unknown) => void } }));
vi.mock("@/components/features/wishlists/wishlist-hearts", () => ({ useWishlistHearts: () => hearts.value }));

import { ListingActions } from "./listing-actions";

const cabin = listings[0];
const link = `${window.location.origin}/rooms/${cabin.id}`;

// jsdom has neither a share sheet nor a clipboard: each test gives the page the ones it needs.
function stubNavigator(props: Record<string, unknown>) {
  for (const [key, value] of Object.entries(props)) Object.defineProperty(navigator, key, { value, configurable: true });
}

afterEach(() => {
  hearts.value = null;
  for (const key of ["share", "clipboard"]) Reflect.deleteProperty(navigator, key);
});

describe("ListingActions", () => {
  test("Save hands the place to the wishlist hearts", () => {
    const toggle = vi.fn();
    hearts.value = { savedIds: new Set(), toggle };
    render(<ListingActions listing={cabin} />);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(toggle).toHaveBeenCalledWith(cabin);
  });

  test("a saved place reads Saved, with the heart filled", () => {
    hearts.value = { savedIds: new Set([cabin.id]), toggle: vi.fn() };
    render(<ListingActions listing={cabin} />);
    expect(screen.getByRole("button", { name: "Saved" }).querySelector("svg")).toHaveAttribute("fill", "var(--color-rausch)");
  });

  test("Share opens the device's share sheet when it has one", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ share });
    render(<ListingActions listing={cabin} />);
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() => expect(share).toHaveBeenCalledWith({ title: cabin.title, url: link }));
  });

  test("closing the share sheet isn't a failure, and copies nothing", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("closed", "AbortError"));
    const writeText = vi.fn();
    stubNavigator({ share, clipboard: { writeText } });
    render(<ListingActions listing={cabin} />);
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeEmptyDOMElement();
  });

  test("without a share sheet, Share copies the link and says so", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ clipboard: { writeText } });
    render(<ListingActions listing={cabin} />);
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    expect(await screen.findByText("Link copied")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(link);
  });

  test("says so when the link can't be copied", async () => {
    stubNavigator({ clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
    render(<ListingActions listing={cabin} />);
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    expect(await screen.findByText("Couldn't copy the link")).toBeInTheDocument();
  });
});
