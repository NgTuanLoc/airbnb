using Airbnb.Messaging;
using Airbnb.Payments.Contracts;
using Airbnb.Payments.Data;
using Airbnb.Payments.Provider;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.Payments.Handlers;

// Give back whatever the provider took for a booking: queued (on payments.refunds, through the outbox) by a void.
public sealed record RefundPayment(string BookingId);

// Compensation, at the provider: a guest cancelled a confirmed booking (booking-cancelled), or the monolith voided the
// payment (RefundPayment). The provider refunds a succeeded charge and has nothing to give back otherwise. While the
// charge is still processing there, or the provider can't be reached, the call throws and the message is retried
// (1 s, 3 s, 10 s, then 1, 5 and 30 minutes). Repeats change nothing.
internal sealed class BookingCancelledRefund(ProviderClient provider, PaymentsDbContext db, TimeProvider time) : IMessageHandler<BookingCancelled>
{
    public Task HandleAsync(BookingCancelled message, CancellationToken cancellationToken) =>
        Refunds.RefundAsync(message.BookingId, provider, db, time, cancellationToken);
}

internal sealed class RefundPaymentHandler(ProviderClient provider, PaymentsDbContext db, TimeProvider time) : IMessageHandler<RefundPayment>
{
    public Task HandleAsync(RefundPayment message, CancellationToken cancellationToken) =>
        Refunds.RefundAsync(message.BookingId, provider, db, time, cancellationToken);
}

internal static class Refunds
{
    public static async Task RefundAsync(string bookingId, ProviderClient provider, PaymentsDbContext db, TimeProvider time, CancellationToken cancellationToken)
    {
        await provider.RefundAsync(bookingId, cancellationToken);
        // A voided payment stays voided: that's what the booking side asked for. Only the delivery that moves the payment
        // records the refund for the audit trail, in the same transaction.
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var refunded = await db.Payments
            .Where(p => p.BookingId == bookingId && p.Status == PaymentStatus.Succeeded)
            .ExecuteUpdateAsync(set => set
                .SetProperty(p => p.Status, PaymentStatus.Refunded)
                .SetProperty(p => p.UpdatedAt, time.GetUtcNow()), cancellationToken);
        if (refunded > 0)
        {
            db.Audit("payment.refunded", null, "booking", bookingId);
            await db.SaveChangesAsync(cancellationToken);
        }
        await transaction.CommitAsync(cancellationToken);
    }
}
