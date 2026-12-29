import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import type { AuditEntry } from "../api/audit";
import { ApiResponseOfIReadOnlyListOfAdminBookingDto } from "../api/generated/api";
import { AuditEntryDto } from "../api/generated/audit";
import { bookings, entries } from "../test/fixtures";
import { categoryOfAction, collectIds, dailyByCategory, describe, newAccounts, type Names, type Part } from "./activity";

afterEach(() => {
  vi.unstubAllEnvs();
});

const names: Names = {
  accounts: new Map([
    ["usr_maria", "Maria Silva"],
    ["usr_tom", "Tom Ito"],
  ]),
  listings: new Map([["l1", "Ocean View Loft"]]),
  bookings: new Map(ApiResponseOfIReadOnlyListOfAdminBookingDto.parse(bookings).data?.map((b) => [b.id, b])),
};
const none: Names = { accounts: new Map(), listings: new Map(), bookings: new Map() };

const maria = { actorId: "usr_maria", subjectType: "user", subjectId: "usr_maria" };
const toms = (listingId: string) => ({ actorId: "usr_tom", subjectType: "listing", subjectId: listingId });
const marias = (bookingId: string) => ({ actorId: "usr_maria", subjectType: "booking", subjectId: bookingId });
const system = (bookingId: string) => ({ actorId: null, subjectType: "booking", subjectId: bookingId });

function entry(action: string, subject: Partial<AuditEntry>, details: Record<string, string> = {}): AuditEntry {
  return {
    id: "019b5f6e-0000-7000-8000-000000000099",
    action,
    actorId: null,
    subjectType: "user",
    subjectId: "usr_maria",
    occurredAt: "2026-12-27T11:00:00+00:00",
    recordedAt: "2026-12-27T11:00:01+00:00",
    traceId: null,
    details,
    ...subject,
  };
}

const read = (parts: Part[]) => parts.map((part) => (typeof part === "string" ? part : part.text)).join("");
const links = (parts: Part[]) => parts.filter((part) => typeof part !== "string");

const requested = { listingId: "l1", checkIn: "2027-01-10", checkOut: "2027-01-13", guests: "2", total: "812.00" };

test.each([
  ["account.registered", maria, { method: "google" }, "Maria Silva created an account with Google"],
  ["account.registered", maria, { method: "github" }, "Maria Silva created an account with GitHub"],
  ["account.registered", maria, { method: "sso-acme" }, "Maria Silva created an account with single sign-on"],
  ["account.registered", maria, { method: "password" }, "Maria Silva created an account"],
  ["account.signed-in", maria, { method: "password", ip: "203.0.113.7" }, "Maria Silva signed in"],
  ["account.signed-out", maria, {}, "Maria Silva signed out"],
  ["account.connection-added", maria, { method: "google" }, "Maria Silva connected Google"],
  ["account.connection-removed", maria, { method: "github" }, "Maria Silva disconnected GitHub"],
  ["listing.created", toms("l1"), { title: "Ocean View Loft" }, "Tom Ito listed a new room, Ocean View Loft"],
  ["listing.updated", toms("l1"), { changed: "price,photos" }, "Tom Ito edited Ocean View Loft: price, photos"],
  ["listing.listed", toms("l1"), {}, "Tom Ito listed Ocean View Loft again"],
  ["listing.unlisted", toms("l1"), {}, "Tom Ito unlisted Ocean View Loft"],
  ["booking.requested", marias("bk_1"), requested, "Maria Silva requested Ocean View Loft for 3 nights, $812"],
  ["booking.requested", marias("bk_9"), { ...requested, checkOut: "2027-01-11", total: "319.20" }, "Maria Silva requested Ocean View Loft for 1 night, $319.20"],
  ["booking.confirmed", system("bk_1"), {}, "The booking for Ocean View Loft was confirmed"],
  ["booking.declined", system("bk_3"), {}, "The booking for Ocean View Loft was declined"],
  ["booking.released", system("bk_gone"), { reason: "invalid_card" }, "A booking was released: the card was refused"],
  ["booking.released", system("bk_gone"), { reason: "payments_unavailable" }, "A booking was released: payments weren't available"],
  ["booking.cancelled", marias("bk_2"), { from: "confirmed" }, "Maria Silva cancelled the booking for Cozy cabin in the pines"],
  ["payment.refunded", system("bk_2"), {}, "The guest was refunded for Cozy cabin in the pines"],
  ["review.posted", maria, {}, "review.posted"],
])("each action reads as its sentence: %s → %s", (action, subject, details, sentence) => {
  expect(read(describe(entry(action, subject, details), names))).toBe(sentence);
});

test("names link to their account, room and booking", () => {
  expect(links(describe(entry("booking.requested", marias("bk_1"), requested), names))).toEqual([
    { kind: "account", id: "usr_maria", text: "Maria Silva" },
    { kind: "room", id: "l1", text: "Ocean View Loft" },
  ]);
  expect(links(describe(entry("booking.confirmed", system("bk_1")), names))).toEqual([
    { kind: "booking", id: "bk_1", text: "The booking" },
    { kind: "room", id: "l1", text: "Ocean View Loft" },
  ]);
});

test("an entry whose names can't be found still reads as a sentence", () => {
  expect(read(describe(entry("account.signed-in", maria), none))).toBe("Someone signed in");
  expect(read(describe(entry("listing.created", toms("l7"), { title: "Ocean View Loft" }), none))).toBe(
    "Someone listed a new room, Ocean View Loft",
  );
  expect(read(describe(entry("listing.unlisted", toms("l7")), none))).toBe("Someone unlisted a room");
  expect(read(describe(entry("booking.requested", marias("bk_9"), requested), none))).toBe(
    "Someone requested a room for 3 nights, $812",
  );
  expect(read(describe(entry("booking.confirmed", system("bk_gone")), none))).toBe("The booking for a room was confirmed");
  expect(links(describe(entry("booking.released", system("bk_gone"), { reason: "card_lost" }), none))).toEqual([]);
  expect(read(describe(entry("booking.released", system("bk_gone"), { reason: "card_lost" }), none))).toBe(
    "A booking was released",
  );
});

test("collectIds gathers actors, user subjects, rooms from requested bookings and booking subjects, once each", () => {
  expect(collectIds(z.array(AuditEntryDto).parse(entries))).toEqual({
    accounts: ["usr_maria", "usr_tom"],
    listings: ["l1", "l2"],
    bookings: ["bk_1", "bk_2", "bk_3", "bk_gone"],
  });
});

test("an action's category is its kind of subject", () => {
  expect(categoryOfAction("account.signed-in")).toBe("accounts");
  expect(categoryOfAction("listing.updated")).toBe("rooms");
  expect(categoryOfAction("booking.confirmed")).toBe("bookings");
  expect(categoryOfAction("payment.refunded")).toBe("bookings");
  expect(categoryOfAction("review.posted")).toBeUndefined();
});

test("daily counts group by category with every day present", () => {
  const rows = [
    { date: "2026-12-21", action: "account.registered", count: 2 },
    { date: "2026-12-21", action: "account.signed-in", count: 5 },
    { date: "2026-12-23", action: "listing.updated", count: 1 },
    { date: "2026-12-27", action: "booking.requested", count: 2 },
    { date: "2026-12-27", action: "payment.refunded", count: 1 },
    { date: "2026-12-27", action: "review.posted", count: 4 },
    { date: "2026-12-28", action: "account.registered", count: 9 },
  ];

  const days = dailyByCategory(rows, new Date(2026, 11, 21), new Date(2026, 11, 28));

  expect(days.map((day) => day.date)).toEqual([
    "2026-12-21",
    "2026-12-22",
    "2026-12-23",
    "2026-12-24",
    "2026-12-25",
    "2026-12-26",
    "2026-12-27",
  ]);
  expect(days[0]).toEqual({ date: "2026-12-21", accounts: 7, rooms: 0, bookings: 0, newAccounts: 2 });
  expect(days[1]).toEqual({ date: "2026-12-22", accounts: 0, rooms: 0, bookings: 0, newAccounts: 0 });
  expect(days[2]).toEqual({ date: "2026-12-23", accounts: 0, rooms: 1, bookings: 0, newAccounts: 0 });
  expect(days[6]).toEqual({ date: "2026-12-27", accounts: 0, rooms: 0, bookings: 3, newAccounts: 0 });
  expect(newAccounts(days)).toBe(2);
});

test("a day the clocks change on is one day", () => {
  vi.stubEnv("TZ", "America/New_York");

  const days = dailyByCategory([], new Date(2026, 9, 30), new Date(2026, 10, 3));

  expect(days.map((day) => day.date)).toEqual(["2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02"]);
});
