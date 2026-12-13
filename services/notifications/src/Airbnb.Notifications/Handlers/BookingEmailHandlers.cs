using Airbnb.Messaging;
using Airbnb.Notifications.Contracts;
using Airbnb.Notifications.Data;
using Airbnb.Notifications.Email;
using Airbnb.Notifications.Reminders;

namespace Airbnb.Notifications.Handlers;

// Each handler claims its email and sends it inside one transaction: an SMTP failure rolls the claim back and the message
// retries the message; a duplicate delivery finds the claim and does nothing.

public sealed record NotificationsSettings(Uri Frontend);

internal sealed class BookingConfirmedHandler(
    NotificationsDbContext db, SmtpEmailSender sender, NotificationsSettings settings, TimeProvider time) : IMessageHandler<BookingConfirmed>
{
    public async Task HandleAsync(BookingConfirmed booking, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        if (!await db.TryClaimAsync(booking.BookingId, EmailKinds.Confirmed, time.GetUtcNow(), cancellationToken))
        {
            return;
        }

        var reminder = await db.PendingReminders.FindAsync([booking.BookingId], cancellationToken);
        if (reminder is { Cancelled: true })
        {
            // The cancellation overtook this event: a "confirmed" email now would only confuse.
            await transaction.CommitAsync(cancellationToken);
            return;
        }
        // The reminder's schedule: committed with the confirmation, and sent by DueReminderSweep once due.
        db.PendingReminders.Add(new PendingReminder
        {
            BookingId = booking.BookingId,
            ListingId = booking.ListingId,
            ListingTitle = booking.ListingTitle,
            GuestName = booking.GuestName,
            GuestEmail = booking.GuestEmail,
            CheckOut = booking.CheckOut,
            DueAt = ReminderTime.For(booking.CheckOut),
        });
        await db.SaveChangesAsync(cancellationToken);

        await sender.SendAsync(EmailComposer.Confirmed(booking, settings.Frontend), cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }
}

internal sealed class BookingCancelledHandler(
    NotificationsDbContext db, SmtpEmailSender sender, NotificationsSettings settings, TimeProvider time) : IMessageHandler<BookingCancelled>
{
    public async Task HandleAsync(BookingCancelled booking, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        if (!await db.TryClaimAsync(booking.BookingId, EmailKinds.Cancelled, time.GetUtcNow(), cancellationToken))
        {
            return;
        }

        // Marked rather than deleted, so a confirmation arriving late knows the booking is gone.
        var reminder = await db.PendingReminders.FindAsync([booking.BookingId], cancellationToken);
        if (reminder is null)
        {
            db.PendingReminders.Add(new PendingReminder
            {
                BookingId = booking.BookingId,
                ListingId = booking.ListingId,
                ListingTitle = booking.ListingTitle,
                GuestName = booking.GuestName,
                GuestEmail = booking.GuestEmail,
                CheckOut = booking.CheckOut,
                DueAt = ReminderTime.For(booking.CheckOut),
                Cancelled = true,
            });
        }
        else
        {
            reminder.Cancelled = true;
        }
        await db.SaveChangesAsync(cancellationToken);

        await sender.SendAsync(EmailComposer.Cancelled(booking, settings.Frontend), cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }
}
