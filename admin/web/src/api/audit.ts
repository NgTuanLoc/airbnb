import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { collectIds, type Names } from "../lib/activity";
import { namesFor } from "./admin";
import { getJson, queryString } from "./client";
import { AuditEntryDto, DailyCountDto } from "./generated/audit";

// The audit trail, through the console's backend: who did what to which account, room or booking.

export type AuditEntry = z.output<typeof AuditEntryDto>;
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

// Entries per local day and action, from `from` to `to` (the audit service counts them in `timeZone`).
export const dailyQuery = ({ from, to, timeZone }: { from: Date; to: Date; timeZone: string }) => {
  const params = { from: from.toISOString(), to: to.toISOString(), timeZone };
  return queryOptions({
    queryKey: ["daily", params],
    queryFn: () => getJson(`/api/audit/entries/daily${queryString(params)}`, z.array(DailyCountDto)),
  });
};
