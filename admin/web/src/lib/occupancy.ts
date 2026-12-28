import { addDays } from "./dates";

// Nights booked, from the confirmed stays the API lists for a span: per room, per city, and the fullest rooms.

export type Stay = Readonly<{ listingId: string; checkIn: string; checkOut: string }>;

// Which of `count` nights from `from` the stays book: a stay books its check-in night up to the night before
// check-out. Calendar dates compare as strings.
export function nightsBooked(stays: readonly Stay[], from: string, count: number): boolean[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i)).map((night) =>
    stays.some(({ checkIn, checkOut }) => checkIn <= night && night < checkOut),
  );
}

export function staysByRoom(stays: readonly Stay[]): ReadonlyMap<string, Stay[]> {
  const rooms = new Map<string, Stay[]>();
  for (const stay of stays) rooms.set(stay.listingId, [...(rooms.get(stay.listingId) ?? []), stay]);
  return rooms;
}

export type CityShare = Readonly<{ city: string; rooms: number; booked: number; nights: number; share: number }>;

// Each city's booked room-nights over the nights its rooms have in the span (tonight alone: its rooms with a stay),
// the busiest `limit` first; on a tie, the city with more rooms.
export function busiestCities(
  rooms: readonly Readonly<{ id: string; city: string }>[],
  stays: readonly Stay[],
  from: string,
  count: number,
  limit = 7,
): CityShare[] {
  const staysOf = staysByRoom(stays);
  const cities = new Map<string, { rooms: number; booked: number }>();
  for (const room of rooms) {
    const booked = nightsBooked(staysOf.get(room.id) ?? [], from, count).filter(Boolean).length;
    const city = cities.get(room.city) ?? { rooms: 0, booked: 0 };
    cities.set(room.city, { rooms: city.rooms + 1, booked: city.booked + booked });
  }
  return [...cities]
    .map(([city, { rooms: inCity, booked }]) => ({
      city,
      rooms: inCity,
      booked,
      nights: inCity * count,
      share: booked / (inCity * count),
    }))
    .toSorted((a, b) => b.share - a.share || b.rooms - a.rooms || a.city.localeCompare(b.city))
    .slice(0, limit);
}

// The `limit` rooms with the most nights booked in the span, each with its nights; ties keep the rooms' order.
export function fullestRooms<T extends Readonly<{ id: string }>>(
  rooms: readonly T[],
  stays: readonly Stay[],
  from: string,
  count: number,
  limit: number,
) {
  const staysOf = staysByRoom(stays);
  return rooms
    .map((room) => {
      const nights = nightsBooked(staysOf.get(room.id) ?? [], from, count);
      return { room, nights, booked: nights.filter(Boolean).length };
    })
    .toSorted((a, b) => b.booked - a.booked)
    .slice(0, limit);
}
