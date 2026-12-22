import { z } from "zod";
import type { Stay } from "@/lib/types";
import { callApi } from "./request";
import { staySchema } from "./schemas";

export function fetchAvailability(listingId: string): Promise<Stay[]> {
  return callApi(`/api/listings/${encodeURIComponent(listingId)}/availability`, z.array(staySchema));
}
