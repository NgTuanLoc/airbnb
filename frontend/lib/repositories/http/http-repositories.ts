import { z } from "zod";
import {
  citySchema,
  experienceSchema,
  hostSchema,
  listingSchema,
  serviceSchema,
} from "@/lib/api-client/schemas";
import { listingQueryString } from "@/lib/search/filters";
import type { CityRepository } from "../city-repository";
import type { ExperienceRepository } from "../experience-repository";
import type { HostRepository } from "../host-repository";
import type { ListingRepository } from "../listing-repository";
import type { ReviewRepository } from "../review-repository";
import type { ServiceRepository } from "../service-repository";
import { apiFetch, apiFetchPage } from "./api-fetch";
import { createHttpReviewRepository } from "./http-review-repository";

export interface Repositories {
  listings: ListingRepository;
  experiences: ExperienceRepository;
  services: ServiceRepository;
  hosts: HostRepository;
  reviews: ReviewRepository;
  cities: CityRepository;
}

function categoryQuery(category?: string): string {
  return category && category !== "All" ? `?category=${encodeURIComponent(category)}` : "";
}

export function createHttpRepositories(baseUrl: string): Repositories {
  async function list<T extends z.ZodType>(path: string, schema: T): Promise<z.infer<T>[]> {
    const data = await apiFetch(baseUrl, path, z.array(schema));
    if (data === null) throw new Error(`GET ${path} returned 404`);
    return data;
  }

  const byId =
    <T extends z.ZodType>(resource: string, schema: T) =>
    (id: string) =>
      // "." and ".." survive encodeURIComponent, then URL() resolves them as dot segments
      // (escaping out of the /api/<resource>/ path), so short-circuit them to a 404-equivalent null.
      id === "." || id === ".."
        ? Promise.resolve(null)
        : apiFetch(baseUrl, `/api/${resource}/${encodeURIComponent(id)}`, schema);

  return {
    listings: {
      // ponytail: 100 is the most the API gives at once. Follow its pages when the catalog outgrows that.
      findAll: (filters = {}) => list(`/api/listings?limit=100${listingQueryString(filters).replace("?", "&")}`, listingSchema),
      findPage: async (filters, page, limit) => {
        const path = `/api/listings?page=${page}&limit=${limit}${listingQueryString(filters).replace("?", "&")}`;
        const { items, total } = await apiFetchPage(baseUrl, path, z.array(listingSchema));
        return { listings: items, total };
      },
      findById: byId("listings", listingSchema),
    },
    experiences: {
      findAll: (filters) => list(`/api/experiences${categoryQuery(filters?.category)}`, experienceSchema),
      findById: byId("experiences", experienceSchema),
    },
    services: {
      findAll: (filters) => list(`/api/services${categoryQuery(filters?.category)}`, serviceSchema),
      findById: byId("services", serviceSchema),
    },
    hosts: { findById: byId("hosts", hostSchema) },
    reviews: createHttpReviewRepository(baseUrl),
    cities: { findAll: () => list("/api/cities", citySchema) },
  };
}
