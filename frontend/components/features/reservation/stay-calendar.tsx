"use client";

import { formatDateRange, nightsBetween, toIsoDate } from "@/lib/reservation/dates";
import { BookingCalendar } from "./booking-calendar";
import { useReservation } from "./reservation-panel";

/** The page's own calendar under the amenities: two months, picking the same dates as the card. */
export function StayCalendar({ city }: Readonly<{ city: string }>) {
  const { minNights, state } = useReservation();
  const { checkIn, checkOut } = state;
  let heading = "Select check-in date";
  let detail = minNights > 1 ? `Minimum stay: ${minNights} nights` : "Add your travel dates for exact pricing";
  if (checkIn && checkOut) {
    const nights = nightsBetween(checkIn, checkOut);
    heading = `${nights} ${nights === 1 ? "night" : "nights"} in ${city}`;
    detail = formatDateRange(toIsoDate(checkIn), toIsoDate(checkOut));
  } else if (checkIn) {
    heading = "Select checkout date";
  }

  return (
    <section aria-labelledby="stay-calendar" className="hidden border-b border-hairline py-8 lg:block">
      <h2 id="stay-calendar" className="text-display-sm text-ink">
        {heading}
      </h2>
      <p className="mb-6 mt-1 text-body-sm text-muted">{detail}</p>
      <BookingCalendar
        month={state.month}
        months={2}
        checkIn={checkIn}
        checkOut={checkOut}
        blockedRanges={state.blockedRanges}
        minNights={minNights}
        onSelect={state.select}
        onMonthChange={state.setMonth}
      />
      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={state.clear}
          disabled={!checkIn}
          className="text-title-sm text-ink underline disabled:text-muted disabled:no-underline"
        >
          Clear dates
        </button>
      </div>
    </section>
  );
}
