import { beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen, userEvent, waitFor, within } from "@/lib/test-utils";
import { hostListingInputSchema } from "@/lib/host/schemas";
import { validInput } from "@/lib/host/test-fixtures";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
const api = vi.hoisted(() => ({ createHostListing: vi.fn(), updateHostListing: vi.fn() }));
vi.mock("@/lib/host/actions", () => api);
const saved = (id: string) => ({ ok: true, data: { id } });

const UPLOADED_URL = "/api/photos/0192f3a4b5c6d7e8f9a0b1c2d3e4f5a6";
// The uploader has its own tests; here it is a button that hands over one finished upload.
vi.mock("./photo-uploader", () => ({
  PhotoUploader: ({ remaining, onReady, onPendingChange }: { remaining: number; onReady: (url: string) => void; onPendingChange?: (count: number) => void }) => (
    <>
      <button type="button" onClick={() => onReady(UPLOADED_URL)}>{`fake upload, ${remaining} left`}</button>
      <button type="button" onClick={() => onPendingChange?.(1)}>fake start</button>
    </>
  ),
}));

import { HostListingForm } from "./host-listing-form";

beforeEach(() => {
  push.mockReset();
  api.createHostListing.mockReset();
  api.updateHostListing.mockReset();
});

async function fillStepOne() {
  await userEvent.type(screen.getByLabelText("Title"), "Sunny cabin by the lake");
  await userEvent.selectOptions(screen.getByLabelText("Property type"), "Entire cabin");
  await userEvent.selectOptions(screen.getByLabelText("Category"), "Cabins");
  await userEvent.type(screen.getByLabelText("Description"), "A bright cabin with a deck and a view of the water.");
}

async function fillLocation() {
  await userEvent.selectOptions(screen.getByLabelText("City"), "aspen");
  await userEvent.type(screen.getByLabelText("Address"), "Castle Creek Road, Aspen");
}

const next = () => userEvent.click(screen.getByRole("button", { name: "Next" }));
const steps = () => within(screen.getByRole("navigation", { name: "Listing steps" }));
const editing = () => render(<HostListingForm mode="edit" listingId="hl-1" initial={hostListingInputSchema.parse(validInput)} />);
// A listing with this many photos the gallery doesn't offer, each in no room.
const editingWithPhotos = (count: number) => {
  const photos = Array.from({ length: count }, (_, i) => `https://images.unsplash.com/photo-old-${i}?w=1200&q=80`);
  const initial = hostListingInputSchema.parse({ ...validInput, photos, photoRooms: photos.map(() => "") });
  return render(<HostListingForm mode="edit" listingId="hl-1" initial={initial} />);
};
const toPhotos = async () => {
  await next();
  await next();
};

describe("HostListingForm", () => {
  test("won't leave step 1 until its fields are valid", async () => {
    render(<HostListingForm mode="create" />);

    await next();

    expect(screen.getByText("Titles need 5–80 characters")).toBeInTheDocument();
    expect(screen.getByText("Pick a property type")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Tell us about your place" })).toBeInTheDocument();
  });

  test("walks through all five steps and publishes", async () => {
    api.createHostListing.mockResolvedValue(saved("hl-new"));
    render(<HostListingForm mode="create" />);

    await fillStepOne();
    await next();
    await fillLocation();
    await next();
    await userEvent.click(screen.getByRole("checkbox", { name: "Wifi" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Smoke alarm" }));
    await userEvent.click(screen.getByRole("button", { name: "Photo 2" }));
    await userEvent.click(screen.getByRole("button", { name: "Photo 1" }));
    await next();
    expect(screen.getByRole("heading", { name: "House rules and arrival" })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Check-in from"), "4:00 PM");
    await userEvent.click(screen.getByRole("checkbox", { name: "Quiet hours" }));
    await userEvent.type(screen.getByLabelText("Check-in instructions"), "The lockbox is by the door.");
    await next();
    await userEvent.clear(screen.getByLabelText("Price per night"));
    await userEvent.type(screen.getByLabelText("Price per night"), "150");
    await userEvent.clear(screen.getByLabelText("Minimum stay (nights)"));
    await userEvent.type(screen.getByLabelText("Minimum stay (nights)"), "2");
    await userEvent.click(screen.getByRole("button", { name: "Publish" }));

    const sent = api.createHostListing.mock.calls[0][0];
    expect(sent).toMatchObject({
      title: "Sunny cabin by the lake", cityId: "aspen", address: "Castle Creek Road, Aspen", amenities: ["Wifi", "Smoke alarm"],
      checkInFrom: 16, checkInUntil: null, checkOutBy: 11, quietHoursFrom: 22, quietHoursUntil: 7,
      checkInInstructions: "The lockbox is by the door.", pricePerNight: 150, minNights: 2, weeklyDiscount: 0,
    });
    expect(sent.photos).toHaveLength(2);
    expect(sent.photoRooms).toEqual(["", ""]);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/host/listings?created=hl-new"));
  });

  test("won't leave the location step without an address, which only booked guests see", async () => {
    render(<HostListingForm mode="create" />);
    await fillStepOne();
    await next();
    await userEvent.selectOptions(screen.getByLabelText("City"), "aspen");

    await next();

    expect(screen.getByText("Addresses need 5–200 characters")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Where is it, and how big?" })).toBeInTheDocument();
    expect(screen.getByLabelText("Address")).toHaveAccessibleDescription("Only guests with a confirmed booking see it.");
  });

  test("the house rules step: check-in has no limit unless set, and quiet hours can be turned off", async () => {
    api.updateHostListing.mockResolvedValue(saved("hl-1"));
    render(<HostListingForm mode="edit" listingId="hl-1" initial={hostListingInputSchema.parse({ ...validInput, quietHoursFrom: 23, quietHoursUntil: 8 })} />);
    await userEvent.click(steps().getByRole("button", { name: /House rules & arrival/ }));

    expect(screen.getByLabelText("Check-in until")).toHaveDisplayValue("No limit");
    expect(screen.getByLabelText("Checkout by")).toHaveDisplayValue("11:00 AM");
    expect(screen.getByLabelText("Quiet hours from")).toHaveDisplayValue("11:00 PM");
    expect(screen.getByLabelText("Quiet hours until")).toHaveDisplayValue("8:00 AM");
    expect(screen.getByLabelText("Check-in instructions")).toHaveAccessibleDescription("Only guests with a confirmed booking see these.");

    await userEvent.click(screen.getByRole("checkbox", { name: "Quiet hours" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Events allowed" }));
    expect(screen.queryByLabelText("Quiet hours from")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(api.updateHostListing).toHaveBeenCalledWith(
      "hl-1",
      expect.objectContaining({ quietHoursFrom: null, quietHoursUntil: null, eventsAllowed: true, smokingAllowed: false }),
    );
  });

  test("the price step says which stays each discount is for", async () => {
    editing();
    await userEvent.click(steps().getByRole("button", { name: /Price & review/ }));

    expect(screen.getByLabelText("Weekly discount (%)")).toHaveAccessibleDescription("For stays of 7 to 27 nights");
    expect(screen.getByLabelText("Monthly discount (%)")).toHaveAccessibleDescription("For stays of 28 nights or more");
  });

  test("won't leave the photo step without a photo", async () => {
    render(<HostListingForm mode="create" />);
    await fillStepOne();
    await next();
    await fillLocation();
    await next();

    await next();
    expect(screen.getByText("Pick 1 to 20 photos")).toBeInTheDocument();
  });

  test("stops at twenty photos", async () => {
    editingWithPhotos(20);
    await toPhotos();

    await userEvent.click(screen.getByRole("button", { name: "Photo 1" }));

    expect(screen.getByRole("button", { name: "Photo 1" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "fake upload, 0 left" })).toBeInTheDocument();
  });

  test("each picked photo names its room, the first marked as the cover", async () => {
    api.updateHostListing.mockResolvedValue(saved("hl-1"));
    editing();
    await toPhotos();

    const picked = within(screen.getByRole("list", { name: "Your photos" })).getAllByRole("listitem");
    expect(picked).toHaveLength(2);
    expect(picked[0]).toHaveTextContent("Cover");
    expect(picked[1]).not.toHaveTextContent("Cover");
    expect(screen.getByLabelText("Room for photo 1")).toHaveValue("Exterior");
    await userEvent.selectOptions(screen.getByLabelText("Room for photo 2"), "Kitchen");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(api.updateHostListing.mock.calls[0][1]).toMatchObject({ photoRooms: ["Exterior", "Kitchen"] });
  });

  test("a photo keeps its room when one before it is removed", async () => {
    api.updateHostListing.mockResolvedValue(saved("hl-1"));
    editing();
    await toPhotos();
    await userEvent.selectOptions(screen.getByLabelText("Room for photo 2"), "Kitchen");

    await userEvent.click(screen.getByRole("button", { name: "Photo 1" }));

    expect(screen.getByLabelText("Room for photo 1")).toHaveValue("Kitchen");
    expect(screen.queryByLabelText("Room for photo 2")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(api.updateHostListing.mock.calls[0][1]).toMatchObject({ photos: [validInput.photos[1]], photoRooms: ["Kitchen"] });
  });

  test("an uploaded photo joins the selection", async () => {
    render(<HostListingForm mode="create" />);
    await fillStepOne();
    await next();
    await fillLocation();
    await next();
    await userEvent.click(screen.getByRole("button", { name: "Photo 1" }));
    await userEvent.click(screen.getByRole("button", { name: "fake upload, 19 left" }));

    const uploaded = screen.getByRole("button", { name: "Uploaded photo 1" });
    expect(uploaded).toHaveAttribute("aria-pressed", "true");
    expect(uploaded).toHaveTextContent("2");
    expect(screen.getByRole("button", { name: "fake upload, 18 left" })).toBeInTheDocument();
  });

  test("an upload still processing holds its photo slot and keeps the host on the photos step", async () => {
    editingWithPhotos(19);
    await toPhotos();
    await userEvent.click(screen.getByRole("button", { name: "fake start" }));

    await userEvent.click(screen.getByRole("button", { name: "Photo 1" }));
    expect(screen.getByRole("button", { name: "Photo 1" })).toHaveAttribute("aria-pressed", "false");

    await next();
    expect(screen.getByText("Wait for photos to finish processing")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Amenities and photos" })).toBeInTheDocument();
  });

  test("editing shows the listing's uploaded photos as selected", async () => {
    const initial = hostListingInputSchema.parse({ ...validInput, photos: [UPLOADED_URL, validInput.photos[0]] });
    render(<HostListingForm mode="edit" listingId="hl-1" initial={initial} />);
    await next();
    await next();

    const uploaded = screen.getByRole("button", { name: "Uploaded photo 1" });
    expect(uploaded).toHaveAttribute("aria-pressed", "true");
    expect(uploaded).toHaveTextContent("1");
  });

  test("editing shows a photo the gallery no longer offers, until it's deselected", async () => {
    const retired = "https://images.unsplash.com/photo-1475087542963-13ab5e611954?w=800&q=80";
    const initial = hostListingInputSchema.parse({ ...validInput, photos: [retired, validInput.photos[0]] });
    render(<HostListingForm mode="edit" listingId="hl-1" initial={initial} />);
    await next();
    await next();

    await userEvent.click(screen.getByRole("button", { name: "Uploaded photo 1" }));

    expect(screen.queryByRole("button", { name: "Uploaded photo 1" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { pressed: true })).toHaveLength(1);
  });

  test("editing starts prefilled and saves to the listing", async () => {
    api.updateHostListing.mockResolvedValue(saved("hl-1"));
    render(<HostListingForm mode="edit" listingId="hl-1" initial={hostListingInputSchema.parse(validInput)} />);

    expect(screen.getByLabelText("Title")).toHaveValue("Sunny cabin by the lake");
    await next();
    await next();
    await next();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(api.updateHostListing).toHaveBeenCalledWith("hl-1", hostListingInputSchema.parse(validInput));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/host/listings"));
  });

  test("invalidates the listings and search-listings queries before navigating away", async () => {
    api.updateHostListing.mockResolvedValue(saved("hl-1"));
    const { queryClient } = render(<HostListingForm mode="edit" listingId="hl-1" initial={hostListingInputSchema.parse(validInput)} />);
    const spy = vi.spyOn(queryClient, "invalidateQueries");
    await next();
    await next();
    await next();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(spy).toHaveBeenCalledWith({ queryKey: ["listings"] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ["search-listings"] });
    expect(spy.mock.invocationCallOrder[0]).toBeLessThan(push.mock.invocationCallOrder[0]);
  });

  test("shows an API failure and stays on the review step", async () => {
    api.updateHostListing.mockResolvedValueOnce({ ok: false, error: "Listing not found" });
    render(<HostListingForm mode="edit" listingId="hl-1" initial={hostListingInputSchema.parse(validInput)} />);
    await next();
    await next();
    await next();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Listing not found");
    expect(push).not.toHaveBeenCalled();
  });

  test("editing jumps straight to any step from the step bar", async () => {
    editing();

    await userEvent.click(steps().getByRole("button", { name: /Amenities & photos/ }));

    expect(screen.getByRole("heading", { name: "Amenities and photos" })).toBeInTheDocument();
    expect(steps().getByRole("button", { name: /Amenities & photos/ })).toHaveAttribute("aria-current", "step");
  });

  test("editing saves from any step, without going through the rest", async () => {
    api.updateHostListing.mockResolvedValue(saved("hl-1"));
    editing();

    await userEvent.clear(screen.getByLabelText("Title"));
    await userEvent.type(screen.getByLabelText("Title"), "Sunny cabin with a sauna");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(api.updateHostListing).toHaveBeenCalledWith("hl-1", expect.objectContaining({ title: "Sunny cabin with a sauna" }));
  });

  test("saving with a mistake on another step opens that step and saves nothing", async () => {
    editing();
    await userEvent.click(steps().getByRole("button", { name: /Price & review/ }));
    await userEvent.clear(screen.getByLabelText("Price per night"));
    await userEvent.type(screen.getByLabelText("Price per night"), "1");
    await userEvent.click(steps().getByRole("button", { name: /Basics/ }));

    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("heading", { name: "Set your price and review" })).toBeInTheDocument();
    expect(screen.getByLabelText("Price per night")).toHaveAttribute("aria-invalid", "true");
    expect(steps().getByRole("button", { name: /Price & review/ })).toHaveAccessibleName(/has a problem/);
    expect(api.updateHostListing).not.toHaveBeenCalled();
  });

  test("creating can go back to a finished step from the step bar, but not ahead", async () => {
    render(<HostListingForm mode="create" />);
    expect(steps().getByRole("button", { name: /Location & size/ })).toBeDisabled();

    await fillStepOne();
    await next();
    await userEvent.click(steps().getByRole("button", { name: /Basics/ }));

    expect(screen.getByRole("heading", { name: "Tell us about your place" })).toBeInTheDocument();
    expect(steps().getByRole("button", { name: /Location & size/ })).toBeEnabled();
    expect(steps().getByRole("button", { name: /Amenities & photos/ })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();
  });

  test("a preview of the listing follows the form as it's filled in", async () => {
    editing();
    const preview = within(screen.getByRole("region", { name: "Preview" }));
    expect(preview.getByText("Sunny cabin by the lake")).toBeInTheDocument();
    expect(preview.getByText("Aspen, USA")).toBeInTheDocument();
    expect(preview.getByText("$180")).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText("Title"));
    await userEvent.type(screen.getByLabelText("Title"), "Lake house");

    expect(preview.getByText("Lake house")).toBeInTheDocument();
  });

  test("Back is disabled while the listing is being saved", async () => {
    let resolveUpdate: (value: unknown) => void = () => {};
    api.updateHostListing.mockReturnValueOnce(new Promise((resolve) => { resolveUpdate = resolve; }));
    render(<HostListingForm mode="edit" listingId="hl-1" initial={hostListingInputSchema.parse(validInput)} />);
    await next(); await next(); await next();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("button", { name: "Back" })).toBeDisabled();
    resolveUpdate(saved("hl-1"));
  });
});
