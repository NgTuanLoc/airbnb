import { describe, expect, test } from "vitest";
import { getRepositories } from "@/lib/repositories";
import { GET } from "./route";

describe("GET /api/listings", () => {
  test("returns a successful envelope with all listings", async () => {
    const res = await GET(new Request("http://localhost/api/listings"));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.meta.total).toBe(body.data.length);
  });

  test("filters by the category query param", async () => {
    const res = await GET(new Request("http://localhost/api/listings?category=Cabins"));
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.every((l: { category: string }) => l.category === "Cabins")).toBe(true);
  });
});

describe("GET /api/listings pages (the homepage)", () => {
  test("serves one page of the matches, with how many match in all", async () => {
    const cabins = await getRepositories().listings.findAll({ category: "Cabins" });
    const res = await GET(new Request("http://localhost/api/listings?category=Cabins&page=2&limit=2"));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.data).toEqual(cabins.slice(2, 4));
    expect(body.meta).toEqual({ total: cabins.length, page: 2, limit: 2 });
  });

  test.each(["page=0&limit=24", "page=1.5&limit=24", "page=two&limit=24", "page=1&limit=101", "page=1"])(
    "answers %s with a 400",
    async (query) => {
      const res = await GET(new Request(`http://localhost/api/listings?${query}`));
      expect(res.status).toBe(400);
      expect((await res.json()).success).toBe(false);
    },
  );
});

describe("GET /api/listings search params", () => {
  test("filters by price range", async () => {
    const res = await GET(new Request("http://localhost/api/listings?minPrice=200&maxPrice=300"));
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.every((l: { pricePerNight: number }) => l.pricePerNight >= 200 && l.pricePerNight <= 300)).toBe(true);
  });

  test("filters by location", async () => {
    const res = await GET(new Request("http://localhost/api/listings?location=Aspen"));
    const body = await res.json();
    expect(body.data.every((l: { location: { city: string } }) => l.location.city === "Aspen")).toBe(true);
  });
});
