using Airbnb.Notifications.Data;
using Airbnb.Notifications.Email;
using Airbnb.Notifications.Handlers;
using MailKit.Net.Smtp;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MimeKit;

namespace Airbnb.Notifications.Reminders;

public static class ReviewReminders
{
    // Sends one booking's reminder unless it was cancelled or already sent. False when nothing was sent. One that can
    // never arrive keeps its claim, so it isn't tried again on every sweep.
    private static async Task<bool> SendAsync(
        NotificationsDbContext db, SmtpEmailSender sender, NotificationsSettings settings, TimeProvider time,
        ILogger logger, string bookingId, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var reminder = await db.PendingReminders.AsNoTracking().SingleOrDefaultAsync(r => r.BookingId == bookingId, cancellationToken);
        if (reminder is null or { Cancelled: true }
            || !await db.TryClaimAsync(bookingId, EmailKinds.ReviewReminder, time.GetUtcNow(), cancellationToken))
        {
            return false;
        }
        var sent = true;
        try
        {
            await sender.SendAsync(EmailComposer.ReviewReminder(reminder, settings.Frontend), cancellationToken);
        }
        catch (Exception exception) when (IsUndeliverable(exception))
        {
            logger.LogWarning(exception, "Giving up on booking {BookingId}'s review reminder: its address can't get email", bookingId);
            sent = false;
        }
        await transaction.CommitAsync(cancellationToken);
        return sent;
    }

    // The address itself is the problem: no email can be made for it, or the server refuses it for good (a 5xx answer).
    private static bool IsUndeliverable(Exception exception) =>
        exception is ParseException
            or NotSupportedException
            or SmtpCommandException { ErrorCode: SmtpErrorCode.RecipientNotAccepted, StatusCode: >= (SmtpStatusCode)500 };

    // "Send due reminders now" (an AppHost dashboard command): every reminder still waiting, whatever its date, so the
    // flow can be tried without waiting for a real check-out. Without a configured key the endpoint doesn't exist.
    [System.Diagnostics.CodeAnalysis.SuppressMessage("Sonar", "S107", Justification = "Minimal API parameters: each is injected or bound, none is passed by a caller")]
    public static void MapSendDue(this IEndpointRouteBuilder app) =>
        app.MapPost("/reminders/send-due", async Task<IResult> (
            IConfiguration configuration, NotificationsDbContext db, SmtpEmailSender sender, NotificationsSettings settings,
            TimeProvider time, ILogger<DueReminderSweep> logger, [FromHeader(Name = AdminKey.Header)] string? key, CancellationToken cancellationToken) =>
            AdminKey.Check(configuration, key)
                ?? TypedResults.Ok(new { sent = await SendWaitingAsync(db, sender, settings, time, logger, dueBy: null, cancellationToken) }));

    // Every reminder not cancelled and not yet sent, due by the given time (or all of them). Returns how many went out.
    // Throws when the mail server or the database is down: the rest would fail too, and all of them stay waiting.
    public static async Task<int> SendWaitingAsync(
        NotificationsDbContext db, SmtpEmailSender sender, NotificationsSettings settings, TimeProvider time,
        ILogger logger, DateTimeOffset? dueBy, CancellationToken cancellationToken)
    {
        var waiting = await db.PendingReminders.AsNoTracking()
            .Where(r => !r.Cancelled
                && (dueBy == null || r.DueAt <= dueBy)
                && !db.SentEmails.Any(e => e.BookingId == r.BookingId && e.Kind == EmailKinds.ReviewReminder))
            .Select(r => r.BookingId)
            .ToListAsync(cancellationToken);
        var sent = 0;
        foreach (var bookingId in waiting)
        {
            try
            {
                if (await SendAsync(db, sender, settings, time, logger, bookingId, cancellationToken))
                {
                    sent++;
                }
            }
            catch (SmtpCommandException exception)
            {
                // The server answered, but not to this one (a full mailbox, say): it stays waiting, the others go on.
                logger.LogWarning(exception, "Booking {BookingId}'s review reminder was refused; trying again next time", bookingId);
            }
        }
        return sent;
    }
}
