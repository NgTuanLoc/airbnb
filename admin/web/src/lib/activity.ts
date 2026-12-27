import type { AdminBooking } from "../api/admin";
import type { AuditEntry, DailyCount } from "../api/audit";
import { formatMoney } from "./format";

// The audit trail's entries as the operator reads them: a category per kind of thing, and a plain sentence per action
// whose names link to the account, room or booking.

export type Category = "accounts" | "rooms" | "bookings";

const categoryOfKind = new Map<string, Category>([
  ["account", "accounts"],
  ["listing", "rooms"],
  ["booking", "bookings"],
  ["payment", "bookings"],
]);

// account.* → accounts, listing.* → rooms, booking.* and payment.* → bookings.
export function categoryOfAction(action: string): Category | undefined {
  return categoryOfKind.get(action.split(".", 1)[0]);
}

// A local day's entries by category; new accounts are its registrations.
export type CategoryDay = { date: string; newAccounts: number } & Record<Category, number>;

// Each local day from `from` to `to`, days without entries included, from the audit service's counts per day and action
// (counted in the browser's time zone). Actions of no category aren't counted.
export function dailyByCategory(rows: readonly DailyCount[], from: Date, to: Date): CategoryDay[] {
  const days = new Map<string, CategoryDay>();
  for (
    let day = from;
    day.getTime() < to.getTime();
    day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
  ) {
    const date = calendarDate(day);
    days.set(date, { date, accounts: 0, rooms: 0, bookings: 0, newAccounts: 0 });
  }
  for (const { date, action, count } of rows) {
    const day = days.get(date);
    const category = categoryOfAction(action);
    if (!day || !category) continue;
    day[category] += count;
    if (action === "account.registered") day.newAccounts += count;
  }
  return [...days.values()];
}

export const newAccounts = (days: readonly CategoryDay[]) => days.reduce((sum, day) => sum + day.newAccounts, 0);

// "2026-12-21": the local calendar date, as the audit service writes it.
function calendarDate(date: Date) {
  const twoDigits = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
}

const subjectTypes = { accounts: "user", rooms: "listing", bookings: "booking" } as const;

export function subjectTypeOf(category: Category) {
  return subjectTypes[category];
}

export type Ids = { accounts: string[]; listings: string[]; bookings: string[] };

// The accounts, rooms and bookings a page of entries names, each once and sorted (the same page asks the same way).
export function collectIds(entries: readonly AuditEntry[]): Ids {
  const accounts = new Set<string>();
  const listings = new Set<string>();
  const bookings = new Set<string>();
  const subjects = new Map([
    ["user", accounts],
    ["listing", listings],
    ["booking", bookings],
  ]);
  for (const entry of entries) {
    if (entry.actorId) accounts.add(entry.actorId);
    subjects.get(entry.subjectType)?.add(entry.subjectId);
    if (entry.action === "booking.requested" && entry.details.listingId) listings.add(entry.details.listingId);
  }
  const sorted = (set: Set<string>) => [...set].toSorted((a, b) => a.localeCompare(b));
  return { accounts: sorted(accounts), listings: sorted(listings), bookings: sorted(bookings) };
}

export type Names = {
  accounts: ReadonlyMap<string, string>;
  listings: ReadonlyMap<string, string>;
  bookings: ReadonlyMap<string, AdminBooking>;
};

export type Part = string | { kind: "account" | "room" | "booking"; id: string; text: string };

// An entry as a sentence: "Maria Silva requested Ocean View Loft for 3 nights, $812". A name that can't be found reads
// "Someone" or "a room", without a link; an action the console doesn't know reads as itself.
export function describe(entry: AuditEntry, names: Names): Part[] {
  const { details, subjectId } = entry;
  const actor = account(entry.actorId, names);
  const room = (id: string | undefined, title?: string) => roomPart(id, (id && names.listings.get(id)) || title);
  switch (entry.action) {
    case "account.registered":
      return [actor, ` created an account${withMethod(details.method)}`];
    case "account.signed-in":
      return [actor, " signed in"];
    case "account.signed-out":
      return [actor, " signed out"];
    case "account.connection-added":
      return [actor, ` connected ${methodName(details.method)}`];
    case "account.connection-removed":
      return [actor, ` disconnected ${methodName(details.method)}`];
    case "listing.created":
      return [actor, " listed a new room, ", room(subjectId, details.title)];
    case "listing.updated":
      return [actor, " edited ", room(subjectId), ...changes(details.changed)];
    case "listing.listed":
      return [actor, " listed ", room(subjectId), " again"];
    case "listing.unlisted":
      return [actor, " unlisted ", room(subjectId)];
    case "booking.requested":
      return [actor, " requested ", room(details.listingId), stay(details)];
    case "booking.confirmed":
    case "booking.declined":
      return [
        booking(subjectId, names, "The booking"),
        " for ",
        bookedRoom(subjectId, names),
        ` was ${outcome(entry.action)}`,
      ];
    case "booking.released":
      return [released(details.reason)];
    case "booking.cancelled":
      return [actor, " cancelled ", booking(subjectId, names, "the booking"), " for ", bookedRoom(subjectId, names)];
    case "payment.refunded":
      return ["The guest was refunded for ", bookedRoom(subjectId, names)];
    default:
      return [entry.action];
  }
}

function account(id: string | null, names: Names): Part {
  const name = id && names.accounts.get(id);
  return id && name ? { kind: "account", id, text: name } : "Someone";
}

function roomPart(id: string | undefined, title: string | undefined): Part {
  if (id && title) return { kind: "room", id, text: title };
  return title ?? "a room";
}

function booking(id: string, names: Names, text: string): Part {
  return names.bookings.has(id) ? { kind: "booking", id, text } : text;
}

// A booking's room, from the looked-up booking.
function bookedRoom(bookingId: string, names: Names): Part {
  const found = names.bookings.get(bookingId);
  return found ? { kind: "room", id: found.listingId, text: found.listingTitle } : "a room";
}

const providers = new Map([
  ["google", "Google"],
  ["github", "GitHub"],
]);

// A sign-in method as people know it; single sign-on providers are "sso-<company>".
function methodName(method: string | undefined) {
  if (!method) return "a sign-in method";
  return providers.get(method) ?? (method.startsWith("sso-") ? "single sign-on" : method);
}

function withMethod(method: string | undefined) {
  return method && method !== "password" ? ` with ${methodName(method)}` : "";
}

function changes(changed: string | undefined) {
  return changed ? [`: ${changed.replaceAll(",", ", ")}`] : [];
}

const DAY_MS = 86_400_000;

// " for 3 nights, $812"
function stay({ checkIn, checkOut, total }: Record<string, string | undefined>) {
  const nights = Math.round((Date.parse(checkOut ?? "") - Date.parse(checkIn ?? "")) / DAY_MS);
  const amount = Number(total);
  const length = Number.isFinite(nights) ? ` for ${plural(nights, "night")}` : "";
  return Number.isFinite(amount) && total ? `${length}, ${formatMoney(amount)}` : length;
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function outcome(action: string) {
  return action === "booking.confirmed" ? "confirmed" : "declined";
}

const releaseReasons = new Map([
  ["invalid_card", "the card was refused"],
  ["payments_unavailable", "payments weren't available"],
]);

function released(reason: string | undefined) {
  const why = reason && releaseReasons.get(reason);
  return why ? `A booking was released: ${why}` : "A booking was released";
}
