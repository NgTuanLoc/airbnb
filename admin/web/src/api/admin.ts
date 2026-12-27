import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import type { Ids, Names } from "../lib/activity";
import { browserTimeZone, type Interval, type Span } from "../lib/ranges";
import { getData, getPage, queryString } from "./client";
import {
  ApiResponseOfIncomeReportDto,
  ApiResponseOfIReadOnlyListOfAdminAccountDto,
  ApiResponseOfIReadOnlyListOfAdminBookingDto,
  ApiResponseOfIReadOnlyListOfListingDto,
  type AdminBookingDtoOutput,
} from "./generated/api";

// The API's admin endpoints, through the console's backend: rooms, bookings and accounts, read-only.

export type AdminBooking = AdminBookingDtoOutput;
export type Listing = NonNullable<z.output<typeof ApiResponseOfIReadOnlyListOfListingDto>["data"]>[number];
export type AdminAccount = NonNullable<z.output<typeof ApiResponseOfIReadOnlyListOfAdminAccountDto>["data"]>[number];

// A list's filters, as the endpoints take them. `ids` looks up to 100 at once, on one page.
export type ListParams = {
  search?: string;
  status?: string;
  hostId?: string;
  listingId?: string;
  guestId?: string;
  page?: number;
  ids?: readonly string[];
};

function search({ ids, ...params }: ListParams) {
  return queryString(ids ? { ...params, ids: ids.join(","), limit: 100 } : params);
}

export const listingsQuery = (params: ListParams) =>
  queryOptions({
    queryKey: ["listings", params],
    queryFn: () => getPage(`/api/admin/listings${search(params)}`, ApiResponseOfIReadOnlyListOfListingDto),
  });

export const bookingsQuery = (params: ListParams) =>
  queryOptions({
    queryKey: ["bookings", params],
    queryFn: () => getPage(`/api/admin/bookings${search(params)}`, ApiResponseOfIReadOnlyListOfAdminBookingDto),
  });

export const accountsQuery = (params: ListParams) =>
  queryOptions({
    queryKey: ["accounts", params],
    queryFn: () => getPage(`/api/admin/accounts${search(params)}`, ApiResponseOfIReadOnlyListOfAdminAccountDto),
  });

// What confirmed bookings brought in over the span (one room's, given its id), bucketed by `interval` in the browser's
// time zone. The report keeps
// the interval it was asked for, so a chart still showing it while the next range loads labels it right.
export type IncomeReport = NonNullable<z.output<typeof ApiResponseOfIncomeReportDto>["data"]> & { interval: Interval };

export const incomeQuery = ({ from, to }: Span, interval: Interval, listingId?: string) => {
  const params = { from: from.toISOString(), to: to.toISOString(), timeZone: browserTimeZone(), interval, listingId };
  return queryOptions({
    queryKey: ["income", params],
    queryFn: async (): Promise<IncomeReport> => ({
      ...(await getData(`/api/admin/income${queryString(params)}`, ApiResponseOfIncomeReportDto)),
      interval,
    }),
  });
};

// Names stay fresh a minute: the feed polls every 5 seconds and shouldn't ask for the same ones each time.
const NAMES_FRESH_MS = 60_000;

// The names behind a page of entries (at most 100 of each). A lookup that fails leaves its names out on purpose: the
// sentences still read, with "Someone" and "a room".
export async function namesFor(client: QueryClient, ids: Ids): Promise<Names> {
  const fresh = { staleTime: NAMES_FRESH_MS };
  const [accounts, listings, bookings] = await Promise.all([
    itemsOf(ids.accounts, () => client.fetchQuery({ ...accountsQuery({ ids: ids.accounts }), ...fresh })),
    itemsOf(ids.listings, () => client.fetchQuery({ ...listingsQuery({ ids: ids.listings }), ...fresh })),
    itemsOf(ids.bookings, () => client.fetchQuery({ ...bookingsQuery({ ids: ids.bookings }), ...fresh })),
  ]);
  return {
    accounts: new Map(accounts.map((account) => [account.id, account.name])),
    listings: new Map(listings.map((listing) => [listing.id, listing.title])),
    bookings: new Map(bookings.map((booking) => [booking.id, booking])),
  };
}

// No ids, no request.
async function itemsOf<T>(ids: readonly string[], fetch: () => Promise<{ items: readonly T[] }>): Promise<readonly T[]> {
  if (ids.length === 0) return [];
  return fetch().then(
    (page) => page.items,
    () => [],
  );
}
