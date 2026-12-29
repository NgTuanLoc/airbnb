import { expect, test } from "vitest";
import { busiestCities, fullestRooms, nightsBooked, type Stay } from "./occupancy";

const stay = (listingId: string, checkIn: string, checkOut: string): Stay => ({ listingId, checkIn, checkOut });

test("a stay books its nights from check-in to the night before check-out, only those in the span", () => {
  const stays = [
    stay("r", "2026-12-20", "2026-12-27"), // over before the span
    stay("r", "2026-12-26", "2026-12-29"), // across its start: the 28th
    stay("r", "2026-12-30", "2026-12-31"), // inside: the 30th
    stay("r", "2027-01-02", "2027-01-09"), // across its end: the 2nd and 3rd
  ];

  expect(nightsBooked(stays, "2026-12-28", 7)).toEqual([true, false, true, false, false, true, true]);
});

test("stays back to back book every night between them", () => {
  const stays = [stay("r", "2026-12-28", "2026-12-30"), stay("r", "2026-12-30", "2027-01-01")];

  expect(nightsBooked(stays, "2026-12-28", 4)).toEqual([true, true, true, true]);
});

const ROOMS = [
  { id: "a1", city: "Aspen" },
  { id: "a2", city: "Aspen" },
  { id: "l1", city: "Lisbon" },
  { id: "k1", city: "Kyoto" },
];
// a1 has the 27th to the 29th, l1 the 28th; x9 isn't a listed room.
const STAYS = [
  stay("a1", "2026-12-27", "2026-12-30"),
  stay("l1", "2026-12-28", "2026-12-29"),
  stay("x9", "2026-12-28", "2026-12-29"),
];

test("tonight, a city's share is its rooms with a stay tonight", () => {
  expect(busiestCities(ROOMS, STAYS, "2026-12-28", 1)).toEqual([
    { city: "Lisbon", rooms: 1, booked: 1, nights: 1, share: 1 },
    { city: "Aspen", rooms: 2, booked: 1, nights: 2, share: 0.5 },
    { city: "Kyoto", rooms: 1, booked: 0, nights: 1, share: 0 },
  ]);
});

test("over several nights, a city's share is its booked room-nights; ties go to the city with more rooms", () => {
  expect(busiestCities(ROOMS, STAYS, "2026-12-28", 2, 2)).toEqual([
    { city: "Aspen", rooms: 2, booked: 2, nights: 4, share: 0.5 },
    { city: "Lisbon", rooms: 1, booked: 1, nights: 2, share: 0.5 },
  ]);
});

test("the fullest rooms come first, each with its nights", () => {
  const fullest = fullestRooms(ROOMS, STAYS, "2026-12-28", 3, 2);

  expect(fullest.map(({ room, booked }) => [room.id, booked])).toEqual([
    ["a1", 2],
    ["l1", 1],
  ]);
  expect(fullest[0].nights).toEqual([true, true, false]);
});
