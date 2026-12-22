import { describe, expect, test } from "vitest";
import { PAYMENT_ERRORS } from "./payment";

describe("PAYMENT_ERRORS", () => {
  test("each payment error has the backend's status and wording", () => {
    expect(PAYMENT_ERRORS).toEqual({
      card_declined: { status: 402, message: "Your card was declined" },
      insufficient_funds: { status: 402, message: "Your card has insufficient funds" },
      invalid_card: { status: 400, message: "Check your card details" },
    });
  });
});
