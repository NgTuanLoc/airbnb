"use client";

import { createContext, use, useState, type ReactNode } from "react";
import { useReservationState, type ReservationState } from "@/lib/hooks/use-reservation-state";
import { fromReservationInitDto, type ReservationInitDto } from "@/lib/reservation/query";
import { ReservationBar } from "./reservation-bar";
import { ReservationCard } from "./reservation-card";

export interface ReservationProviderProps {
  listingId: string;
  pricePerNight: number;
  maxGuests: number;
  /** The shortest stay the listing takes, in nights. */
  minNights?: number;
  initial: ReservationInitDto;
  children: ReactNode;
}

interface Reservation {
  listingId: string;
  pricePerNight: number;
  maxGuests: number;
  minNights: number;
  state: ReservationState;
}

const ReservationContext = createContext<Reservation | null>(null);

/** The one reservation a listing page builds: the card, the mobile bar and the calendar band all pick from it. */
export function ReservationProvider({
  children,
  initial,
  minNights = 1,
  ...listing
}: Readonly<ReservationProviderProps>) {
  const [init] = useState(() => fromReservationInitDto(initial));
  const state = useReservationState({ id: listing.listingId, maxGuests: listing.maxGuests, minNights }, init);
  return <ReservationContext value={{ ...listing, minNights, state }}>{children}</ReservationContext>;
}

export function useReservation(): Reservation {
  const reservation = use(ReservationContext);
  if (!reservation) throw new Error("useReservation needs a ReservationProvider");
  return reservation;
}

/** The reservation card (rail from md up, in flow on mobile) plus the mobile sticky bar. */
export function ReservationPanel() {
  const { listingId, pricePerNight, maxGuests, minNights, state } = useReservation();
  return (
    <>
      <div id="reserve" className="scroll-mt-24">
        <ReservationCard
          listingId={listingId}
          pricePerNight={pricePerNight}
          maxGuests={maxGuests}
          minNights={minNights}
          state={state}
        />
      </div>
      <ReservationBar pricePerNight={pricePerNight} state={state} />
    </>
  );
}
