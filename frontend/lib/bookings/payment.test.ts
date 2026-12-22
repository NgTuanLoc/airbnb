import { describe, expect, test } from "vitest";
import { PAYMENT_ERRORS } from "./payment";

describe("PAYMENT_ERRORS", () => {
  test("each payment error has its wording", () => {
    expect(PAYMENT_ERRORS).toEqual({
      card_declined: "Your card was declined",
      insufficient_funds: "Your card has insufficient funds",
      invalid_card: "Check your card details",
    });
  });
});
