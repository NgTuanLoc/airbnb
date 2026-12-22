import { z } from "zod";

/** Passed through to the payment service once; never stored. */
export const cardSchema = z.object({
  number: z.string().max(30),
  expMonth: z.coerce.number().int(),
  expYear: z.coerce.number().int(),
  cvc: z.string().max(4),
});

export type CardInput = z.infer<typeof cardSchema>;

export type PaymentError = "card_declined" | "insufficient_funds" | "invalid_card";

/** The backend's status and wording for each refused payment. */
export const PAYMENT_ERRORS: Record<PaymentError, { status: 400 | 402; message: string }> = {
  card_declined: { status: 402, message: "Your card was declined" },
  insufficient_funds: { status: 402, message: "Your card has insufficient funds" },
  invalid_card: { status: 400, message: "Check your card details" },
};

/** Stripe-style test cards, shown under the card form. */
export const TEST_CARDS: ReadonlyArray<{ number: string; result: string }> = [
  { number: "4242 4242 4242 4242", result: "succeeds" },
  { number: "4000 0000 0000 0002", result: "is declined" },
  { number: "4000 0000 0000 9995", result: "has insufficient funds" },
  { number: "4000 0000 0000 0077", result: "stays processing" },
];
