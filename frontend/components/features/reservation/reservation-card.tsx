"use client";

import Link from "next/link";
import { Button, buttonClassName } from "@/components/design-system";
import { BookingCalendar } from "./booking-calendar";
import { GuestStepper } from "./guest-stepper";
import { PriceBreakdownList } from "./price-breakdown-list";
import { MAX_NIGHTS_MESSAGE } from "@/lib/bookings/schemas";
import { useReservationState, type ReservationState } from "@/lib/hooks/use-reservation-state";

export interface ReservationCardProps {
  pricePerNight: number;
  maxGuests: number;
  listingId: string;
  /** The shortest stay the listing takes, in nights. */
  minNights?: number;
  state?: ReservationState;
}

export function ReservationCard({ pricePerNight, maxGuests, listingId, minNights = 1, state }: Readonly<ReservationCardProps>) {
  const own = useReservationState({ id: listingId, maxGuests, minNights });
  const s = state ?? own;

  return (
    <aside className="rounded-md border border-hairline bg-canvas p-6 shadow-airbnb">
      <p className={`${minNights > 1 ? "mb-1" : "mb-4"} text-display-md text-ink`}>
        ${pricePerNight} <span className="text-body-md text-muted">night</span>
      </p>
      {minNights > 1 && <p className="mb-4 text-body-sm text-muted">Minimum stay: {minNights} nights</p>}

      <BookingCalendar
        month={s.month}
        checkIn={s.checkIn}
        checkOut={s.checkOut}
        blockedRanges={s.blockedRanges}
        minNights={minNights}
        onSelect={s.select}
        onMonthChange={s.setMonth}
      />

      <div className="mt-4 border-t border-hairline pt-2">
        <GuestStepper value={s.guests} onChange={s.setGuests} maxGuests={maxGuests} />
      </div>

      <output className="block text-body-sm text-error not-empty:mt-4">
        {s.isTooLong && `${MAX_NIGHTS_MESSAGE}. Pick an earlier check-out.`}
      </output>

      {s.bookHref ? (
        <Link href={s.bookHref} className={`${buttonClassName()} mt-4 w-full`}>
          Reserve
        </Link>
      ) : (
        <Button className="mt-4 w-full" disabled>
          Reserve
        </Button>
      )}
      <p className="mt-2 text-center text-body-sm text-muted">You won&apos;t be charged yet</p>

      {s.breakdown && (
        <div className="mt-4">
          <PriceBreakdownList breakdown={s.breakdown} />
        </div>
      )}
    </aside>
  );
}
