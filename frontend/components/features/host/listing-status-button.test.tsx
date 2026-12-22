import { beforeEach, expect, test, vi } from "vitest";
import { render, screen, userEvent, waitFor } from "@/lib/test-utils";

const { setHostListingStatus } = vi.hoisted(() => ({ setHostListingStatus: vi.fn() }));
// The action refreshes the page itself.
vi.mock("@/lib/host/actions", () => ({ setHostListingStatus }));

import { ListingStatusButton } from "./listing-status-button";

beforeEach(() => setHostListingStatus.mockReset().mockResolvedValue({ ok: true, data: null }));

test("unlists a listed listing, and the home page and search show it gone", async () => {
  const { queryClient } = render(<ListingStatusButton listingId="hl-1" status="listed" />);
  const spy = vi.spyOn(queryClient, "invalidateQueries");

  await userEvent.click(screen.getByRole("button", { name: "Unlist" }));

  expect(setHostListingStatus).toHaveBeenCalledWith("hl-1", "unlisted");
  await waitFor(() => expect(spy).toHaveBeenCalledWith({ queryKey: ["search-listings"] }));
  expect(spy).toHaveBeenCalledWith({ queryKey: ["listings"] });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("relists an unlisted listing and shows failures", async () => {
  setHostListingStatus.mockResolvedValueOnce({ ok: false, error: "Listing not found" });
  render(<ListingStatusButton listingId="hl-1" status="unlisted" />);
  await userEvent.click(screen.getByRole("button", { name: "Relist" }));
  expect(setHostListingStatus).toHaveBeenCalledWith("hl-1", "listed");
  expect(await screen.findByRole("alert")).toHaveTextContent("Listing not found");
});
