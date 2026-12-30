import type { Booking } from "@/lib/types";

/** As on Airbnb (and in the API): a stay can be reviewed from its checkout day until 14 days after. */
export const REVIEW_WINDOW_DAYS = 14;

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Whether a stay can be reviewed today. The API decides; this decides what the trips pages offer. */
export function isReviewable(booking: Pick<Booking, "status" | "checkOut">, today: string): boolean {
  return (
    booking.status === "confirmed" &&
    booking.checkOut <= today &&
    today <= addDays(booking.checkOut, REVIEW_WINDOW_DAYS)
  );
}
