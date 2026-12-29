import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import type { Ids, Names } from "../lib/activity";
import { addDays } from "../lib/dates";
import { browserTimeZone, type Interval, type Span } from "../lib/ranges";
import { getData, getPage, queryString } from "./client";
import {
  ApiResponseOfIncomeReportDto,
  ApiResponseOfIReadOnlyListOfAdminAccountDto,
  ApiResponseOfIReadOnlyListOfAdminBookingDto,
  ApiResponseOfIReadOnlyListOfAdminStayDto,
  ApiResponseOfIReadOnlyListOfListingDto,
  type AdminBookingDtoOutput,
  type AdminStayDtoOutput,
} from "./generated/api";

// The API's admin endpoints, through the console's backend: rooms, bookings and accounts, read-only.

export type AdminBooking = AdminBookingDtoOutput;
export type Listing = NonNullable<z.output<typeof ApiResponseOfIReadOnlyListOfListingDto>["data"]>[number];
export type AdminAccount = NonNullable<z.output<typeof ApiResponseOfIReadOnlyListOfAdminAccountDto>["data"]>[number];
export type Stay = AdminStayDtoOutput;

// A list's filters, as the endpoints take them. `ids` looks up to 100 at once, on one page.
export type ListParams = {
  search?: string;
  status?: string;
  hostId?: string;
  listingId?: string;
  guestId?: string;
  // A calendar date: the bookings that check in that day.
  checkIn?: string;
  page?: number;
  limit?: number;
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

const LISTED_PAGE = 100;

// Every listed room, in pages of 100.
// ponytail: a request per 100 rooms; ask the API for counts per city if rooms run to the thousands.
export const listedRoomsQuery = () =>
  queryOptions({
    queryKey: ["listings", "listed"],
    queryFn: async () => {
      const page = (number: number) =>
        getPage(
          `/api/admin/listings${queryString({ status: "listed", limit: LISTED_PAGE, page: number })}`,
          ApiResponseOfIReadOnlyListOfListingDto,
        );
      const first = await page(1);
      const more = Math.max(0, Math.ceil(first.total / LISTED_PAGE) - 1);
      const rest = await Promise.all(Array.from({ length: more }, (_, i) => page(i + 2)));
      return [first, ...rest].flatMap(({ items }) => items);
    },
  });

// The confirmed stays with a night among the `nights` from `from` (a calendar date), and the span they were read for, so
// figures still showing them while the next span loads count the right nights.
export const staysQuery = (from: string, nights: number) =>
  queryOptions({
    queryKey: ["stays", from, nights],
    queryFn: async () => ({
      from,
      nights,
      stays: await getData(
        `/api/admin/stays${queryString({ from, to: addDays(from, nights) })}`,
        ApiResponseOfIReadOnlyListOfAdminStayDto,
      ),
    }),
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
    itemsOf(ids.accounts, () => client.query({ ...accountsQuery({ ids: ids.accounts }), ...fresh })),
    itemsOf(ids.listings, () => client.query({ ...listingsQuery({ ids: ids.listings }), ...fresh })),
    itemsOf(ids.bookings, () => client.query({ ...bookingsQuery({ ids: ids.bookings }), ...fresh })),
  ]);
  return {
    accounts: new Map(accounts.map((account) => [account.id, account.name])),
    listings: new Map(listings.map((listing) => [listing.id, listing.title])),
    bookings: new Map(bookings.map((booking) => [booking.id, booking])),
  };
}

// No ids, no request.
async function itemsOf<T>(
  ids: readonly string[],
  fetch: () => Promise<{ items: readonly T[] }>,
): Promise<readonly T[]> {
  if (ids.length === 0) return [];
  return fetch().then(
    (page) => page.items,
    () => [],
  );
}
