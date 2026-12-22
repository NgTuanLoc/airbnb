import type { PriceBreakdown } from "@/lib/types";

// The API's fees (Bookings module), for the fake bookings and quotes.
const CLEANING_FEE = 75;
const SERVICE_FEE_RATE = 0.14;

export function calculatePriceBreakdown(pricePerNight: number, nights: number): PriceBreakdown {
  const nightlySubtotal = pricePerNight * nights;
  const serviceFee = Math.round(nightlySubtotal * SERVICE_FEE_RATE);
  const lineItems = [
    { label: `$${pricePerNight} x ${nights} night${nights === 1 ? "" : "s"}`, amount: nightlySubtotal },
    { label: "Cleaning fee", amount: CLEANING_FEE },
    { label: "Airbnb service fee", amount: serviceFee },
  ];
  return { lineItems, total: nightlySubtotal + CLEANING_FEE + serviceFee };
}
