using Airbnb.Messaging;
using Airbnb.Modules.Bookings.Contracts;

namespace Airbnb.Api.Messaging;

// The payment service's events on its "payments" fanout exchange (its own records; these are the monolith's copies,
// matched by name and camelCase JSON): a payment left processing settles the booking waiting on it.
public sealed record PaymentSucceeded(string BookingId);

public sealed record PaymentDeclined(string BookingId, string? DeclineReason);

internal sealed class PaymentSucceededHandler(IBookingPayments bookings) : IMessageHandler<PaymentSucceeded>
{
    public Task HandleAsync(PaymentSucceeded message, CancellationToken cancellationToken) =>
        bookings.SettleAsync(message.BookingId, paid: true, cancellationToken);
}

internal sealed class PaymentDeclinedHandler(IBookingPayments bookings) : IMessageHandler<PaymentDeclined>
{
    public Task HandleAsync(PaymentDeclined message, CancellationToken cancellationToken) =>
        bookings.SettleAsync(message.BookingId, paid: false, cancellationToken);
}
