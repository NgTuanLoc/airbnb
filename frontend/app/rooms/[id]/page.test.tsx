import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen, within } from "@/lib/test-utils";
import { getRepositories } from "@/lib/repositories";
import { hostListingInputSchema } from "@/lib/host/schemas";
import { validInput } from "@/lib/host/test-fixtures";
import { mockHostProfileRepository } from "@/lib/test/fakes/mock-host-profile-repository";
import type { Listing } from "@/lib/types";

const session = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth/get-session", () => session);

vi.mock("@/lib/api-client/availability", () => ({ fetchAvailability: () => Promise.resolve([]) }));

// Message host navigates with the App Router, which isn't mounted in these tests.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}));

import RoomPage from "./page";

beforeEach(() => {
  session.getSession.mockResolvedValue(null);
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response(null, { status: 202 }))));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const viewPings = () =>
  (vi.mocked(fetch).mock.calls as unknown as [string][]).filter(([url]) => String(url).endsWith("/views"));

describe("RoomPage views", () => {
  test("guests see how often the listing was viewed this week, and their visit is recorded", async () => {
    vi.spyOn(getRepositories().listingViews, "weekly").mockResolvedValue({ listingId: "l1", last7Days: 48, previous7Days: 30 });

    render(await RoomPage({ params: Promise.resolve({ id: "l1" }), searchParams: Promise.resolve({}) }));

    expect(screen.getByText("48 views in the past week")).toBeInTheDocument();
    expect(viewPings()).toEqual([["/api/listings/l1/views", { method: "POST", keepalive: true }]]);
  });

  test("no stats (an outage) shows no line", async () => {
    render(await RoomPage({ params: Promise.resolve({ id: "l1" }), searchParams: Promise.resolve({}) }));

    expect(screen.queryByText(/in the past week/)).not.toBeInTheDocument();
  });

  test("the host's own visits aren't recorded", async () => {
    const host = { id: `u-${crypto.randomUUID()}@example.com`, name: "Ana", email: "ana@example.com" };
    const listing = await getRepositories().hostListings.create(host.id, hostListingInputSchema.parse(validInput));
    session.getSession.mockResolvedValue(host);

    render(await RoomPage({ params: Promise.resolve({ id: listing.id }), searchParams: Promise.resolve({}) }));

    expect(viewPings()).toEqual([]);
  });
});

describe("RoomPage", () => {
  test("renders the listing title, gallery, amenities, and reservation card for a known id", async () => {
    const ui = await RoomPage({ params: Promise.resolve({ id: "l1" }), searchParams: Promise.resolve({}) });
    render(ui);
    expect(screen.getByRole("heading", { level: 1, name: /cozy cabin in the pines/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /what this place offers/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^reserve$/i })).toBeInTheDocument();
  });

  test("offers Share beside the title", async () => {
    render(await RoomPage({ params: Promise.resolve({ id: "l1" }), searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("button", { name: "Share" })).toBeInTheDocument();
  });

  test("calls notFound for an unknown id", async () => {
    await expect(
      RoomPage({ params: Promise.resolve({ id: "does-not-exist" }), searchParams: Promise.resolve({}) }),
    ).rejects.toThrow();
  });

  test("a host listing shows its host and 'New' instead of a rating", async () => {
    const host = { id: `u-${crypto.randomUUID()}@example.com`, name: "Ana", email: "ana@example.com" };
    const repos = getRepositories();
    await mockHostProfileRepository.upsertFromUser(host);
    const listing = await repos.hostListings.create(host.id, hostListingInputSchema.parse(validInput));

    render(await RoomPage({ params: Promise.resolve({ id: listing.id }), searchParams: Promise.resolve({}) }));

    expect(screen.getByRole("heading", { level: 1, name: "Sunny cabin by the lake" })).toBeInTheDocument();
    expect(screen.getAllByText(/New/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Ana/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^reserve$/i })).toBeInTheDocument();
  });

  test("the owner sees manage links instead of the reservation card", async () => {
    const host = { id: `u-${crypto.randomUUID()}@example.com`, name: "Ana", email: "ana@example.com" };
    const listing = await getRepositories().hostListings.create(host.id, hostListingInputSchema.parse(validInput));
    session.getSession.mockResolvedValue(host);

    render(await RoomPage({ params: Promise.resolve({ id: listing.id }), searchParams: Promise.resolve({}) }));

    expect(screen.getByText("This is your listing")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Edit listing" })).toHaveAttribute("href", `/host/listings/${listing.id}/edit`);
    expect(screen.queryByRole("button", { name: /^reserve$/i })).not.toBeInTheDocument();
  });

  test("an unlisted listing shows a notice to guests", async () => {
    const hostId = `u-${crypto.randomUUID()}@example.com`;
    const repos = getRepositories();
    const listing = await repos.hostListings.create(hostId, hostListingInputSchema.parse(validInput));
    await repos.hostListings.setStatus(hostId, listing.id, "unlisted");

    render(await RoomPage({ params: Promise.resolve({ id: listing.id }), searchParams: Promise.resolve({}) }));

    expect(screen.getByText("This place isn't taking bookings right now")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^reserve$/i })).not.toBeInTheDocument();
  });

  test("the reviews band says Guest favorite only for guest favorites", async () => {
    // l3 is a seed listing with isGuestFavorite false and reviewCount > 0.
    render(await RoomPage({ params: Promise.resolve({ id: "l3" }), searchParams: Promise.resolve({}) }));

    expect(screen.getByText(/^\d+ reviews$/)).toBeInTheDocument();
    expect(screen.queryByText(/Guest favorite ·/)).not.toBeInTheDocument();
  });

  test("the reviews band adds the reviews up: how many gave each number of stars", async () => {
    render(await RoomPage({ params: Promise.resolve({ id: "l1" }), searchParams: Promise.resolve({}) }));

    expect(screen.getByRole("list", { name: "Overall rating" })).toBeInTheDocument();
  });

  test("without the summary (an outage) the reviews still show", async () => {
    vi.spyOn(getRepositories().reviews, "summaryFor").mockResolvedValueOnce(null);

    render(await RoomPage({ params: Promise.resolve({ id: "l3" }), searchParams: Promise.resolve({}) }));

    expect(screen.queryByRole("list", { name: "Overall rating" })).not.toBeInTheDocument();
    expect(screen.getByText(/^\d+ reviews$/)).toBeInTheDocument();
  });

  test("guests get the mobile reservation bar and bottom padding for it", async () => {
    session.getSession.mockResolvedValue(null);
    const { container } = render(await RoomPage({ params: Promise.resolve({ id: "l1" }), searchParams: Promise.resolve({}) }));

    expect(screen.getByRole("region", { name: "Reservation summary" })).toBeInTheDocument();
    expect(container.firstElementChild?.className).toContain("pb-24");
  });

  test("guests can pick dates on the page itself, under the amenities", async () => {
    render(await RoomPage({ params: Promise.resolve({ id: "l1" }), searchParams: Promise.resolve({}) }));

    expect(screen.getByRole("region", { name: "Select check-in date" })).toBeInTheDocument();
  });

  test("Show all photos goes to the listing's photo tour", async () => {
    render(await RoomPage({ params: Promise.resolve({ id: "l1" }), searchParams: Promise.resolve({}) }));

    expect(screen.getByRole("link", { name: "Show all photos" })).toHaveAttribute("href", "/rooms/l1/photos");
  });

  test("the owner sees no reservation bar", async () => {
    const host = { id: `u-${crypto.randomUUID()}@example.com`, name: "Ana", email: "ana@example.com" };
    const listing = await getRepositories().hostListings.create(host.id, hostListingInputSchema.parse(validInput));
    session.getSession.mockResolvedValue(host);

    render(await RoomPage({ params: Promise.resolve({ id: listing.id }), searchParams: Promise.resolve({}) }));

    expect(screen.queryByRole("region", { name: "Reservation summary" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Select check-in date" })).not.toBeInTheDocument();
  });

  describe("with dates parsed once on the server", () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(2031, 0, 15));
    });
    afterEach(() => vi.useRealTimers());

    test("valid future dates in searchParams carry through to the Reserve link", async () => {
      const searchParams = Promise.resolve({ checkIn: "2031-02-01", checkOut: "2031-02-04", adults: "2", children: "0" });
      render(await RoomPage({ params: Promise.resolve({ id: "l1" }), searchParams }));

      const bar = screen.getByRole("region", { name: "Reservation summary" });
      expect(within(bar).getByRole("link", { name: "Reserve" })).toHaveAttribute(
        "href", "/book/l1?checkIn=2031-02-01&checkOut=2031-02-04&adults=2&children=0",
      );
    });

    test("past dates in searchParams fall back to Check availability", async () => {
      const searchParams = Promise.resolve({ checkIn: "2031-01-10", checkOut: "2031-01-12" });
      render(await RoomPage({ params: Promise.resolve({ id: "l1" }), searchParams }));

      const bar = screen.getByRole("region", { name: "Reservation summary" });
      expect(within(bar).getByRole("button", { name: "Check availability" })).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "Reserve" })).not.toBeInTheDocument();
    });
  });
});

describe("RoomPage messaging", () => {
  const guest = { id: "u-guest@example.com", name: "Gus", email: "guest@example.com" };
  const open = (id = "l1") => RoomPage({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) });

  test("signed-in guests can message the host", async () => {
    session.getSession.mockResolvedValue(guest);

    render(await open());

    expect(screen.getByRole("button", { name: "Message host" })).toBeInTheDocument();
  });

  test("signed-out visitors log in first", async () => {

    render(await open());

    expect(screen.getByRole("link", { name: "Message host" })).toHaveAttribute("href", "/login?next=%2Frooms%2Fl1");
  });

  test("hosts don't message themselves", async () => {
    const host = { id: `u-${crypto.randomUUID()}@example.com`, name: "Ana", email: "ana@example.com" };
    const listing = await getRepositories().hostListings.create(host.id, hostListingInputSchema.parse(validInput));
    session.getSession.mockResolvedValue(host);

    render(await open(listing.id));

    expect(screen.queryByRole("button", { name: "Message host" })).not.toBeInTheDocument();
  });
});

describe("RoomPage, around the place", () => {
  const renderRoom = async (id: string) =>
    render(await RoomPage({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) }));
  const section = (name: string) => screen.getByRole("region", { name });

  // l1 as the API would serve it with the given details.
  async function serveL1(details: Partial<Listing>) {
    const l1 = await getRepositories().listings.findById("l1");
    vi.spyOn(getRepositories().listings, "findById").mockResolvedValue({ ...l1!, ...details });
  }
  const items = (container: HTMLElement, list: string) =>
    within(within(container).getByRole("list", { name: list })).getAllByRole("listitem").map((item) => item.textContent);

  test("the reservation card says the listing's minimum stay", async () => {
    await serveL1({ minNights: 3 });
    await renderRoom("l1");

    expect(within(document.querySelector<HTMLElement>("#reserve")!).getByText("Minimum stay: 3 nights")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Select check-in date" })).getByText("Minimum stay: 3 nights")).toBeInTheDocument();
  });

  test("shows where the place is, and what the host says about the neighborhood", async () => {
    await serveL1({ neighborhood: "Ten minutes from downtown Aspen, with trailheads up the road." });
    await renderRoom("l1");

    const where = section("Where you’ll be");
    expect(within(where).getByText("Aspen, USA")).toBeInTheDocument();
    expect(within(where).getByText("Ten minutes from downtown Aspen, with trailheads up the road.")).toBeInTheDocument();
  });

  test("lists the house rules, the safety devices and the cancellation policy", async () => {
    await serveL1({ checkInUntil: 20, quietHoursFrom: 22, quietHoursUntil: 7, amenities: ["Wifi", "First aid kit", "Smoke alarm"] });
    await renderRoom("l1");

    const things = section("Things to know");
    expect(items(things, "House rules")).toEqual([
      "Check-in: 3:00 PM – 8:00 PM",
      "Checkout before 11:00 AM",
      "4 guests maximum",
      "No pets",
      "Quiet hours: 10:00 PM – 7:00 AM",
      "No parties or events",
      "No smoking",
    ]);
    expect(items(things, "Safety & property")).toEqual(["Smoke alarm", "Carbon monoxide alarm not reported", "First aid kit"]);
    expect(within(things).getByText("Cancel before your trip starts and you won’t be charged.")).toBeInTheDocument();
  });

  test("suggests things to do in the same city, and nowhere else", async () => {
    const aspen = (await getRepositories().experiences.findAll()).filter((e) => e.location.city === "Aspen");
    await renderRoom("l1");

    const links = within(section("Things to do in Aspen")).getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(links).toEqual(expect.arrayContaining(aspen.map((e) => `/experiences/${e.id}`)));
    expect(links.filter((href) => href?.startsWith("/experiences/"))).toHaveLength(aspen.length);
  });

  test("suggests up to four other stays in the same city, not this one", async () => {
    const others = (await getRepositories().listings.findAll({ location: "Aspen" })).filter((l) => l.id !== "l1").slice(0, 4);
    await renderRoom("l1");

    const hrefs = within(section("More places to stay in Aspen")).getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(hrefs).toEqual(others.map((l) => `/rooms/${l.id}`));
  });

  test("leaves out the suggestions a city has none of", async () => {
    vi.spyOn(getRepositories().experiences, "findAll").mockResolvedValue([]);
    vi.spyOn(getRepositories().listings, "findAll").mockResolvedValue([]);
    await renderRoom("l1");

    expect(screen.queryByRole("region", { name: "Things to do in Aspen" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "More places to stay in Aspen" })).not.toBeInTheDocument();
  });
});
