// @vitest-environment node
import { refresh } from "next/cache";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createHostListing, setHostListingStatus, updateHostListing } from "./actions";
import { PHOTO_OPTIONS } from "./options";
import { hostListingInputSchema, type HostListingInput } from "./schemas";
import { validInput } from "./test-fixtures";
import { getRepositories } from "@/lib/repositories";
import { cookieJar, signIn } from "@/lib/test/next-headers";

vi.mock("next/headers", () => import("@/lib/test/next-headers"));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

// New photos show no room unless the test says which.
const input = (more: Partial<HostListingInput> = {}): HostListingInput => {
  const base = hostListingInputSchema.parse(validInput);
  const photoRooms = more.photos ? more.photos.map(() => "") : base.photoRooms;
  return { ...base, photoRooms, ...more };
};
const refused = (error: string) => ({ ok: false, error });
const findListing = (id: string) => getRepositories().hostListings.findById(id);

async function publish(listing = input()): Promise<string> {
  const created = await createHostListing(listing);
  if (!created.ok) throw new Error(created.error);
  return created.data.id;
}

beforeEach(() => {
  cookieJar.clear();
  vi.mocked(refresh).mockClear();
});

describe("host listing actions", () => {
  test("each needs a session", async () => {
    expect(await createHostListing(input())).toEqual(refused("Log in to continue"));
    expect(await updateHostListing("hl-x", input())).toEqual(refused("Log in to continue"));
    expect(await setHostListingStatus("hl-x", "unlisted")).toEqual(refused("Log in to continue"));
  });

  test("publishes a listed listing of the host's", async () => {
    const host = signIn();

    const created = await createHostListing(input());

    expect(created).toEqual({ ok: true, data: { id: expect.stringMatching(/^hl-/) } });
    const id = created.ok ? created.data.id : "";
    expect(await findListing(id)).toMatchObject({ title: "Sunny cabin by the lake", status: "listed", hostId: host.id });
  });

  test("checks what it's sent", async () => {
    signIn();
    const id = await publish();

    expect(await createHostListing(input({ photos: ["https://evil.example.com/x.jpg"] }))).toEqual(refused("Pick 1 to 20 photos"));
    expect(await updateHostListing(id, input({ title: "Hut" }))).toEqual(refused("Titles need 5–80 characters"));
    expect(await setHostListingStatus(id, "deleted" as "listed")).toMatchObject({ ok: false });
    expect(await findListing(id)).toMatchObject({ title: "Sunny cabin by the lake", status: "listed" });
  });

  test("the owner can update and unlist; the listing keeps its id, and the page refreshes", async () => {
    signIn();
    const id = await publish();

    expect(await updateHostListing(id, input({ title: "Renamed cabin" }))).toEqual({ ok: true, data: { id } });
    expect(await setHostListingStatus(id, "unlisted")).toEqual({ ok: true, data: null });

    expect(await findListing(id)).toMatchObject({ title: "Renamed cabin", status: "unlisted" });
    expect(refresh).toHaveBeenCalledOnce();
  });

  test("another host's listing, or an id that isn't one, is not found", async () => {
    signIn();
    const id = await publish();
    signIn();
    const { hostListings } = getRepositories();
    const update = vi.spyOn(hostListings, "update");
    const setStatus = vi.spyOn(hostListings, "setStatus");

    expect(await updateHostListing(id, input())).toEqual(refused("Listing not found"));
    expect(await setHostListingStatus(id, "unlisted")).toEqual(refused("Listing not found"));
    expect(await updateHostListing("..", input())).toEqual(refused("Listing not found"));
    expect(await setHostListingStatus("../x", "unlisted")).toEqual(refused("Listing not found"));

    expect([update.mock.calls.length, setStatus.mock.calls.length]).toEqual([1, 1]);
    expect(await findListing(id)).toMatchObject({ title: "Sunny cabin by the lake", status: "listed" });
    expect(refresh).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});

// Every uploaded photo must be processed and the signed-in user's own.
describe("host listings with uploaded photos", () => {
  const READY = "/api/photos/0192f3a4b5c6d7e8f9a0b1c2d3e4f5a6";
  const PENDING = "/api/photos/0192f3a4b5c6d7e8f9a0b1c2d3e4f5a7";
  const FOREIGN = "/api/photos/0192f3a4b5c6d7e8f9a0b1c2d3e4f5a8";
  // The API's answer for each photo, as the user whose token asks.
  const photoApi = vi.fn(async (url: URL | string) => {
    const path = new URL(String(url)).pathname;
    const id = path.split("/").at(-1);
    if (path === READY) return Response.json({ success: true, data: { id, status: "ready" } });
    if (path === PENDING) return Response.json({ success: true, data: { id, status: "pending" } });
    return Response.json({ success: false, error: "Photo not found" }, { status: 404 });
  });

  beforeEach(() => {
    vi.stubEnv("API_HTTP", "http://api.test");
    vi.stubGlobal("fetch", photoApi);
    photoApi.mockClear();
    signIn();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test("a pending photo can't be saved yet, and another user's is refused", async () => {
    expect(await createHostListing(input({ photos: [READY, PENDING] }))).toEqual(refused("Wait for photos to finish processing"));
    expect(await createHostListing(input({ photos: [FOREIGN] }))).toEqual(refused("Remove photos that failed to upload"));
  });

  test("ready photos save, and the listing can be edited with them, asked as the signed-in user", async () => {
    const id = await publish(input({ photos: [READY, PHOTO_OPTIONS[0]] }));
    expect((await findListing(id))?.photos).toEqual([READY, PHOTO_OPTIONS[0]]);

    expect(await updateHostListing(id, input({ title: "Renamed cabin", photos: [READY] }))).toEqual({ ok: true, data: { id } });
    expect(await updateHostListing(id, input({ photos: [PENDING] }))).toEqual(refused("Wait for photos to finish processing"));
    expect(photoApi).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      headers: expect.objectContaining({ authorization: `Bearer ${cookieJar.get("session")}` }),
    }));
  });
});
