namespace Airbnb.Payments.Contracts;

// Published on the "payment-events" exchange when a payment leaves processing, by whichever path settled it: the
// charge's own answer, the provider's webhook or a refresh. camelCase JSON; the monolith keeps its own copies.
public sealed record PaymentSucceeded(string BookingId);

public sealed record PaymentDeclined(string BookingId, string? DeclineReason);
