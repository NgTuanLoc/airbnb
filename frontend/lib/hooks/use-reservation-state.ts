"use client";

import { skipToken, useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import { useState } from "react";
import type { GuestCounts } from "@/components/features/reservation/guest-stepper";
import { fetchQuote } from "@/lib/api-client/quote";
import { MAX_NIGHTS } from "@/lib/bookings/schemas";
import { useListingAvailability } from "@/lib/hooks/use-listing-availability";
import { isStayFree } from "@/lib/reservation/availability";
import { nightsBetween, toIsoDate } from "@/lib/reservation/dates";
import type { ReservationInit } from "@/lib/reservation/query";
import type { PriceBreakdown, Stay } from "@/lib/types";

export interface ReservationState {
  month: Date;
  setMonth: (month: Date) => void;
  checkIn: Date | null;
  checkOut: Date | null;
  guests: GuestCounts;
  setGuests: (guests: GuestCounts) => void;
  select: (date: Date) => void;
  /** Drops both dates. */
  clear: () => void;
  blockedRanges: Stay[];
  /** The API's price for the picked stay, once it answers. */
  breakdown: PriceBreakdown | null;
  bookHref: Route | null;
  /** The picked dates are longer than a booking can be. */
  isTooLong: boolean;
}

/** What a reservation needs to know about its listing. */
export interface ReservationListing {
  id: string;
  maxGuests: number;
  /** The shortest stay it takes, in nights. */
  minNights: number;
}

const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);

/** The dates and guests a reservation is being built from, shared by the card and the mobile bar. */
export function useReservationState(listing: ReservationListing, init?: ReservationInit): ReservationState {
  const { id: listingId, maxGuests, minNights } = listing;
  const initialGuests =
    init && init.adults + init.children <= maxGuests ? { adults: init.adults, children: init.children } : { adults: 1, children: 0 };
  const [month, setMonth] = useState<Date>(() => startOfMonth(init?.checkIn ?? new Date()));
  const [checkIn, setCheckIn] = useState<Date | null>(init?.checkIn ?? null);
  const [pickedCheckOut, setPickedCheckOut] = useState<Date | null>(init?.checkOut ?? null);
  const [guests, setGuests] = useState<GuestCounts>(initialGuests);
  const blockedRanges = useListingAvailability(listingId);

  // Prefilled (or since-booked) dates over booked nights, or shorter than the listing's minimum, keep only the check-in,
  // so no stale Reserve link is offered.
  const spansBooked = checkIn !== null && pickedCheckOut !== null && !isStayFree(toIsoDate(checkIn), toIsoDate(pickedCheckOut), blockedRanges);
  const isTooShort = checkIn !== null && pickedCheckOut !== null && nightsBetween(checkIn, pickedCheckOut) < minNights;
  const checkOut = spansBooked || isTooShort ? null : pickedCheckOut;

  function select(date: Date) {
    // The calendar greys out such days, but query-param dates and races can still reach here.
    const spansBookedNights = checkIn !== null && !isStayFree(toIsoDate(checkIn), toIsoDate(date), blockedRanges);
    if (checkIn === null || checkOut !== null || date.getTime() <= checkIn.getTime() || spansBookedNights) {
      setCheckIn(date);
      setPickedCheckOut(null);
      return;
    }
    setPickedCheckOut(date);
  }

  function clear() {
    setCheckIn(null);
    setPickedCheckOut(null);
  }

  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0;
  const isTooLong = nights > MAX_NIGHTS;
  // The stay to price and book: both dates, within the limit.
  const stay = checkIn && checkOut && nights > 0 && !isTooLong ? { checkIn: toIsoDate(checkIn), checkOut: toIsoDate(checkOut) } : null;
  const guestCount = guests.adults + guests.children;
  const { data: quote } = useQuery({
    queryKey: ["quote", listingId, stay?.checkIn, stay?.checkOut, guestCount],
    queryFn: stay ? () => fetchQuote(listingId, { ...stay, guests: guestCount }) : skipToken,
  });
  const breakdown = quote?.priceBreakdown ?? null;
  const bookHref = stay
    ? (`/book/${listingId}?${new URLSearchParams({ ...stay, adults: String(guests.adults), children: String(guests.children) })}` as Route)
    : null;

  return { month, setMonth, checkIn, checkOut, guests, setGuests, select, clear, blockedRanges, breakdown, bookHref, isTooLong };
}
