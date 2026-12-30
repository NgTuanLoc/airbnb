import { z } from "zod";
import { listingSchema } from "@/lib/api-client/schemas";
import type { Listing } from "@/lib/types";
import type { HostListingRepository } from "../host-listing-repository";
import { apiCall, expectData } from "./api-call";

/**
 * Host listings in the API's Stays module. The session's user is the host (so the host ids here go unused), and the API
 * gives them a host profile with their first listing.
 */
export function createHttpHostListingRepository(baseUrl: string): HostListingRepository {
  const path = "/api/host/listings";

  // Someone else's listing is a 404, which reads as null.
  async function own(method: "GET" | "PUT" | "PATCH", target: string, body?: unknown): Promise<Listing | null> {
    const result = await apiCall(baseUrl, method, target, listingSchema, { body });
    return result.status === 404 ? null : expectData(result, method, target);
  }

  return {
    async listForHost() {
      return expectData(await apiCall(baseUrl, "GET", path, z.array(listingSchema)), "GET", path);
    },
    // With the address and check-in instructions the public listing leaves out.
    findById: (id) => own("GET", `${path}/${encodeURIComponent(id)}`),
    async create(_hostId, input) {
      return expectData(await apiCall(baseUrl, "POST", path, listingSchema, { body: input }), "POST", path);
    },
    update: (_hostId, id, input) => own("PUT", `${path}/${encodeURIComponent(id)}`, input),
    setStatus: (_hostId, id, status) => own("PATCH", `${path}/${encodeURIComponent(id)}/status`, { status }),
  };
}
