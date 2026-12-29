import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { collectIds, dailyByCategory, type Names } from "../lib/activity";
import { browserTimeZone, type Span } from "../lib/ranges";
import { namesFor } from "./admin";
import { getJson, queryString } from "./client";
import { AuditEntryDto, DailyCountDto } from "./generated/audit";

// The audit trail, through the console's backend: who did what to which account, room or booking.

export type AuditEntry = z.output<typeof AuditEntryDto>;
export type DailyCount = z.output<typeof DailyCountDto>;

// The audit trail is read again every 5 seconds wherever it shows live.
export const LIVE_MS = 5_000;
export type EntriesParams = {
  subjectType?: string;
  subjectId?: string;
  actorId?: string;
  // An entry's occurredAt: the page before it (older).
  before?: string;
  limit?: number;
};

// A page of entries, newest first, with the names of the accounts, rooms and bookings in them: a page arrives whole,
// so a sentence never shows "Someone" while its names load.
export type NamedEntries = { entries: AuditEntry[]; names: Names };

export async function getNamedEntries(client: QueryClient, params: EntriesParams): Promise<NamedEntries> {
  const entries = await getJson(`/api/audit/entries${queryString(params)}`, z.array(AuditEntryDto));
  return { entries, names: await namesFor(client, collectIds(entries)) };
}

export const entriesQuery = (params: EntriesParams) =>
  queryOptions({
    queryKey: ["entries", params],
    queryFn: ({ client }) => getNamedEntries(client, params),
  });

// The span's local days with their entries by category (the audit service counts them in the browser's time zone).
export const dailyQuery = ({ from, to }: Span) => {
  const params = { from: from.toISOString(), to: to.toISOString(), timeZone: browserTimeZone() };
  return queryOptions({
    queryKey: ["daily", params],
    queryFn: async () =>
      dailyByCategory(await getJson(`/api/audit/entries/daily${queryString(params)}`, z.array(DailyCountDto)), from, to),
  });
};
