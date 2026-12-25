import type { Listing } from "@/lib/types";

export interface ListingFilters {
  location?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  guests?: number;
  bedrooms?: number;
  beds?: number;
  baths?: number;
}

/** One page of the listings that match, and how many match in all. */
export interface ListingPage {
  listings: Listing[];
  total: number;
}

export interface ListingRepository {
  findAll(filters?: ListingFilters): Promise<Listing[]>;
  /** The `page`-th run (from 1) of `limit` matches, in `findAll`'s order. */
  findPage(filters: ListingFilters, page: number, limit: number): Promise<ListingPage>;
  findById(id: string): Promise<Listing | null>;
}
