// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ReviewDto } from "@/lib/api-client/schemas";

const store = vi.hoisted(() => ({ token: "tok_abc" as string | undefined }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (name: string) => (name === "session" && store.token ? { value: store.token } : undefined),
  }),
}));

import { createHttpReviewRepository, toReview } from "./http-review-repository";

const BASE = "http://backend.test";
const repo = createHttpReviewRepository(BASE);
const dto: ReviewDto = {
  id: "l1-r1",
  subjectType: "stay",
  subjectId: "l1",
  authorName: "Sarah",
  authorAvatar: "https://example.com/a.jpg",
  rating: 5,
  body: "Lovely",
  createdAt: "2026-03-01T00:00:00+00:00",
};
const summary = {
  count: 2,
  average: 4,
  distribution: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: stars === 5 || stars === 3 ? 1 : 0 })),
  categories: { cleanliness: 4.5, accuracy: 4, checkIn: 3.5, communication: 4.5, location: 4, value: 3.5 },
  mentions: [{ topic: "Quiet", count: 2 }],
};
const mine = {
  id: "r1",
  bookingId: "bk_1",
  subjectId: "l1",
  rating: 5,
  body: "Lovely",
  createdAt: "2026-03-01T00:00:00+00:00",
};
const review = {
  bookingId: "bk_1",
  rating: 5,
  cleanliness: 5,
  accuracy: 4,
  checkIn: 5,
  communication: 5,
  location: 4,
  value: 4,
  body: "Lovely",
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

let fetchSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  store.token = "tok_abc";
  fetchSpy = vi.spyOn(globalThis, "fetch");
});
afterEach(() => vi.restoreAllMocks());

const lastCall = () => {
  const [url, init] = fetchSpy.mock.calls.at(-1)!;
  return { url: String(url), init: init as RequestInit };
};

describe("createHttpReviewRepository", () => {
  test("findByListingId queries by subject and maps to the frontend Review", async () => {
    fetchSpy.mockResolvedValueOnce(reply(200, { success: true, data: [dto] }));

    expect(await repo.findByListingId("l1")).toEqual([
      {
        id: "l1-r1",
        listingId: "l1",
        authorName: "Sarah",
        authorAvatar: "https://example.com/a.jpg",
        date: "March 2026",
        rating: 5,
        body: "Lovely",
      },
    ]);
    expect(lastCall().url).toBe(`${BASE}/api/reviews?subjectId=l1`);
  });

  test("summaryFor reads the subject's summary without a session", async () => {
    fetchSpy.mockResolvedValueOnce(reply(200, { success: true, data: summary }));

    expect(await repo.summaryFor("l 1")).toEqual(summary);
    expect(lastCall().url).toBe(`${BASE}/api/reviews/summary?subjectId=l%201`);
    expect(lastCall().init.headers).not.toHaveProperty("authorization");
  });

  test("summaryFor reads as no summary when the API can't answer: it decorates the reviews, never breaks the page", async () => {
    fetchSpy
      .mockResolvedValueOnce(reply(404, { success: false, error: "Not found" }))
      .mockResolvedValueOnce(reply(500, { success: false, error: "boom" }))
      .mockRejectedValueOnce(new TypeError("fetch failed"));

    expect(await repo.summaryFor("l1")).toBeNull();
    expect(await repo.summaryFor("l1")).toBeNull();
    expect(await repo.summaryFor("l1")).toBeNull();
  });

  test("listMine reads the guest's reviews with the bearer", async () => {
    fetchSpy.mockResolvedValueOnce(reply(200, { success: true, data: [mine] }));

    expect(await repo.listMine("g1")).toEqual([mine]);
    expect(lastCall().url).toBe(`${BASE}/api/reviews/mine`);
    expect(lastCall().init.headers).toMatchObject({ authorization: "Bearer tok_abc" });
  });

  test("submit posts the review with the bearer", async () => {
    fetchSpy.mockResolvedValueOnce(reply(201, { success: true, data: dto }));

    expect(await repo.submit({ id: "g1", name: "Ana" }, review)).toBe("created");
    expect(lastCall().url).toBe(`${BASE}/api/reviews`);
    expect(lastCall().init.method).toBe("POST");
    expect(JSON.parse(String(lastCall().init.body))).toEqual(review);
    expect(lastCall().init.headers).toMatchObject({ authorization: "Bearer tok_abc" });
  });

  test("submit answers not-found for a booking that isn't the guest's, and the API's words for a refusal", async () => {
    fetchSpy
      .mockResolvedValueOnce(reply(404, { success: false, error: "Booking not found" }))
      .mockResolvedValueOnce(
        reply(409, { success: false, error: "Reviews close 14 days after checkout.", code: "review_window_closed" }),
      );

    expect(await repo.submit({ id: "g1", name: "Ana" }, review)).toBe("not-found");
    expect(await repo.submit({ id: "g1", name: "Ana" }, review)).toEqual({
      refused: "Reviews close 14 days after checkout.",
    });
  });

  test("submit throws on anything else", async () => {
    fetchSpy.mockResolvedValueOnce(reply(500, { success: false, error: "boom" }));

    await expect(repo.submit({ id: "g1", name: "Ana" }, review)).rejects.toThrow(
      "POST /api/reviews failed with 500: boom",
    );
  });
});

describe("toReview", () => {
  test("formats the month in UTC, whatever the server's timezone", () => {
    expect(toReview(dto).date).toBe("March 2026");
    expect(toReview({ ...dto, createdAt: "2026-03-01T00:30:00+02:00" }).date).toBe("February 2026");
    expect(toReview({ ...dto, createdAt: "2025-12-31T23:59:59Z" }).date).toBe("December 2025");
  });
});
