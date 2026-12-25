import type { Listing } from "@/lib/types";
import type { ListingFilters, ListingPage } from "@/lib/repositories/listing-repository";
import { listingQueryString } from "@/lib/search/filters";
import { listingsEnvelopeSchema } from "./schemas";

/** One page (from 1) of a category's places, and how many there are in all. */
export async function fetchListings(category: string, page: number, limit: number): Promise<ListingPage> {
  const query = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (category !== "All") query.set("category", category);
  const res = await fetch(`/api/listings?${query.toString()}`);
  const json: unknown = await res.json();
  const envelope = listingsEnvelopeSchema.parse(json);
  if (!envelope.success) {
    throw new Error(envelope.error ?? "Failed to load listings");
  }
  return { listings: envelope.data ?? [], total: envelope.meta?.total ?? 0 };
}

export async function fetchSearchListings(filters: ListingFilters): Promise<Listing[]> {
  const res = await fetch(`/api/listings${listingQueryString(filters)}`);
  const json: unknown = await res.json();
  const envelope = listingsEnvelopeSchema.parse(json);
  if (!envelope.success) {
    throw new Error(envelope.error ?? "Failed to load listings");
  }
  return envelope.data ?? [];
}
