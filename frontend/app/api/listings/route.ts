import { z } from "zod";
import { getApiListingsParamsLimitMax, getApiListingsParamsPageMax } from "@/lib/api-client/generated";
import { jsonError, withErrorEnvelope } from "@/lib/api-routes/request";
import { getRepositories } from "@/lib/repositories";
import { ok } from "@/lib/api-routes/envelope";

function num(value: string | null): number | undefined {
  if (value === null || value.trim() === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

// Within the API's bounds: a page it would refuse is the browser's mistake (a 400), not a failed call to it (a 500).
const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(getApiListingsParamsPageMax),
  limit: z.coerce.number().int().min(1).max(getApiListingsParamsLimitMax),
});

export const GET = withErrorEnvelope(async (request: Request) => {
  const { searchParams } = new URL(request.url);
  const filters = {
    location: searchParams.get("location") ?? undefined,
    category: searchParams.get("category") ?? undefined,
    minPrice: num(searchParams.get("minPrice")),
    maxPrice: num(searchParams.get("maxPrice")),
    guests: num(searchParams.get("guests")),
    bedrooms: num(searchParams.get("bedrooms")),
    beds: num(searchParams.get("beds")),
    baths: num(searchParams.get("baths")),
  };

  // The homepage asks for a page at a time; the search page, whose map frames every result, for them all.
  if (searchParams.has("page")) {
    const query = pageQuery.safeParse({ page: searchParams.get("page"), limit: searchParams.get("limit") });
    if (!query.success) return jsonError(query.error.issues[0]?.message ?? "Invalid page", 400);
    const { page, limit } = query.data;
    const { listings, total } = await getRepositories().listings.findPage(filters, page, limit);
    return Response.json(ok(listings, { total, page, limit }));
  }

  const data = await getRepositories().listings.findAll(filters);
  return Response.json(ok(data, { total: data.length, page: 1, limit: data.length }));
});
