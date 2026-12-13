using Airbnb.Payments.Contracts;
using Airbnb.Payments.Handlers;
using Microsoft.EntityFrameworkCore;
using Airbnb.Messaging;

namespace Airbnb.Payments.Data;

// A payment leaves processing once, in one transaction with its announcement (the outbox), whichever path gets there
// first: the charge's own answer, the provider's webhook or a refresh. The others find it settled and change nothing,
// except a success that comes after this side gave up, which is refunded.
public static class Settlement
{
    // Status is succeeded or declined. Joins the caller's transaction if one is open, and commits it either way.
    // True when this call moved the payment.
    public static async Task<bool> TrySettleAsync(this PaymentsDbContext db, string bookingId, string status,
        string? declineReason, DateTimeOffset now, CancellationToken cancellationToken)
    {
        if (db.Database.CurrentTransaction is null)
        {
            await db.Database.BeginTransactionAsync(cancellationToken);
        }
        var moved = await db.Payments
            .Where(p => p.BookingId == bookingId && p.Status == PaymentStatus.Processing)
            .ExecuteUpdateAsync(set => set
                .SetProperty(p => p.Status, status)
                .SetProperty(p => p.DeclineReason, declineReason)
                .SetProperty(p => p.UpdatedAt, now), cancellationToken) == 1;
        if (moved && status == PaymentStatus.Succeeded)
        {
            db.Publish(new PaymentSucceeded(bookingId));
        }
        else if (moved)
        {
            db.Publish(new PaymentDeclined(bookingId, declineReason));
        }
        else if (status == PaymentStatus.Succeeded && await IsGivenUpAsync(db, bookingId, cancellationToken))
        {
            // The money was taken after this side gave up on the charge: give it back. The void's own refund may have
            // come too early to find it (the charge was still on its way to the provider).
            db.Publish(new RefundPayment(bookingId));
        }
        await db.SaveChangesAndCommitAsync(cancellationToken);
        return moved;
    }

    // Voided (the booking side gave up), or no payment at all (its claim was released after a refusal).
    private static async Task<bool> IsGivenUpAsync(PaymentsDbContext db, string bookingId, CancellationToken cancellationToken) =>
        await db.Payments.Where(p => p.BookingId == bookingId).Select(p => p.Status).SingleOrDefaultAsync(cancellationToken)
            is null or PaymentStatus.Voided;
}
