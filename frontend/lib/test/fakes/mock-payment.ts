import type { CardInput, PaymentError } from "@/lib/bookings/payment";

function passesLuhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) digit = digit * 2 > 9 ? digit * 2 - 9 : digit * 2;
    sum += digit;
  }
  return sum % 10 === 0;
}

/** The fake payment service: the real one's test cards and card checks. */
export function cardOutcome(card: CardInput, today: Date): PaymentError | "pending" | "succeeded" {
  const digits = card.number.replaceAll(" ", "");
  const expired = card.expYear * 12 + card.expMonth < today.getUTCFullYear() * 12 + today.getUTCMonth() + 1;
  const cvcLength = digits.startsWith("3") ? 4 : 3;
  if (!/^\d{13,19}$/.test(digits) || !passesLuhn(digits) || card.expMonth < 1 || card.expMonth > 12 || expired
    || !new RegExp(String.raw`^\d{${cvcLength}}$`).test(card.cvc)) {
    return "invalid_card";
  }
  if (digits === "4000000000000002") return "card_declined";
  if (digits === "4000000000009995") return "insufficient_funds";
  if (digits === "4000000000000077") return "pending";
  return "succeeded";
}
