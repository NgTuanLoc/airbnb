"use client";

import type { Route } from "next";
import { useState } from "react";
import type { GuestCounts } from "@/components/features/reservation/guest-stepper";
import { toIsoDate } from "@/lib/reservation/dates";
import { parseReservationQuery } from "@/lib/reservation/query";

const NO_GUESTS: GuestCounts = { adults: 0, children: 0 };

/** What a search is for; a results page starts its search bar from its own (searchValuesFrom). */
export interface SearchValues {
  destination: string;
  checkIn: Date | null;
  checkOut: Date | null;
  guests: GuestCounts;
}

const EMPTY_SEARCH: SearchValues = { destination: "", checkIn: null, checkOut: null, guests: NO_GUESTS };

/** A results page's search from its address: /s/<location>?guests&checkIn&checkOut (invalid dates are dropped). */
export function searchValuesFrom(location: string, params: URLSearchParams): SearchValues {
  const stay = parseReservationQuery({
    checkIn: params.get("checkIn") ?? undefined,
    checkOut: params.get("checkOut") ?? undefined,
    adults: params.get("guests") ?? undefined,
  });
  return {
    destination: location.toLowerCase() === "anywhere" ? "" : location,
    checkIn: stay.checkIn,
    checkOut: stay.checkOut,
    guests: params.has("guests") ? { adults: stay.adults, children: 0 } : NO_GUESTS,
  };
}

/** A search in the words its pills show; no search reads "Anywhere · Any week · Add guests". */
export function searchSummary(values: SearchValues = EMPTY_SEARCH): { where: string; when: string; who: string } {
  const total = values.guests.adults + values.guests.children;
  return {
    where: values.destination || "Anywhere",
    when: values.checkIn && values.checkOut ? datesLabel(values.checkIn, values.checkOut) : "Any week",
    who: total > 0 ? guestsLabel(total) : "Add guests",
  };
}

function formatShort(date: Date): string {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function datesLabel(checkIn: Date | null, checkOut: Date | null): string {
  if (checkIn && checkOut) return `${formatShort(checkIn)} – ${formatShort(checkOut)}`;
  return checkIn ? formatShort(checkIn) : "Add dates";
}

function guestsLabel(total: number): string {
  if (total <= 0) return "Add guests";
  return total === 1 ? "1 guest" : `${total} guests`;
}

/** The /s/... results URL for a search. Desktop and mobile search both build it here. */
export function buildSearchUrl(destination: string, guests: GuestCounts, checkIn: Date | null, checkOut: Date | null): Route {
  const trimmed = destination.trim();
  const dest = trimmed ? encodeURIComponent(trimmed) : "anywhere";
  const params = new URLSearchParams();
  const total = guests.adults + guests.children;
  if (total > 0) params.set("guests", String(total));
  if (checkIn) params.set("checkIn", toIsoDate(checkIn));
  if (checkOut) params.set("checkOut", toIsoDate(checkOut));
  const qs = params.toString();
  return (qs ? `/s/${dest}?${qs}` : `/s/${dest}`) as Route;
}

export interface SearchForm {
  destination: string;
  setDestination: (value: string) => void;
  checkIn: Date | null;
  checkOut: Date | null;
  guests: GuestCounts;
  setGuests: (value: GuestCounts) => void;
  selectDate: (date: Date) => void;
  clear: () => void;
  url: Route;
  whenLabel: string;
  whoLabel: string;
}

export function useSearchForm(initial: SearchValues = EMPTY_SEARCH): SearchForm {
  const [destination, setDestination] = useState(initial.destination);
  const [checkIn, setCheckIn] = useState<Date | null>(initial.checkIn);
  const [checkOut, setCheckOut] = useState<Date | null>(initial.checkOut);
  const [guests, setGuests] = useState<GuestCounts>(initial.guests);

  function selectDate(date: Date) {
    if (!checkIn || checkOut) {
      setCheckIn(date);
      setCheckOut(null);
    } else if (date > checkIn) {
      setCheckOut(date);
    } else {
      setCheckIn(date);
    }
  }

  function clear() {
    setDestination("");
    setCheckIn(null);
    setCheckOut(null);
    setGuests(NO_GUESTS);
  }

  const total = guests.adults + guests.children;
  const whenLabel = datesLabel(checkIn, checkOut);
  const whoLabel = guestsLabel(total);

  return {
    destination,
    setDestination,
    checkIn,
    checkOut,
    guests,
    setGuests,
    selectDate,
    clear,
    url: buildSearchUrl(destination, guests, checkIn, checkOut),
    whenLabel,
    whoLabel,
  };
}
