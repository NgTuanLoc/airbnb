using Airbnb.Modules.Bookings.Contracts;
using Airbnb.Modules.Bookings.Data;
using Microsoft.EntityFrameworkCore;
using Airbnb.Messaging;

namespace Airbnb.Modules.Bookings.Payments;

// Settling a pending booking, from the booking request or the reconciler, whichever gets there first. Status is a
// concurrency token, so only one of them moves it (and only the winner's booking-confirmed is sent); the loser gets
// false and the booking as it now is.
internal static class PaymentOutcomes
{
    public static async Task<bool> ConfirmAsync(BookingsDbContext db, Booking booking, TimeProvider time, CancellationToken cancellationToken)
    {
        booking.Status = BookingStatus.Confirmed;
        db.Publish(new BookingConfirmed(
            booking.Id, booking.ListingId, booking.ListingTitle, booking.GuestName, booking.GuestEmail,
            booking.CheckIn, booking.CheckOut, booking.Adults, booking.Children, booking.Total, time.GetUtcNow()));
        db.Audit("booking.confirmed", null, "booking", booking.Id);
        return await SaveAsync(db, booking, cancellationToken);
    }

    public static Task<bool> DeclineAsync(BookingsDbContext db, Booking booking, CancellationToken cancellationToken)
    {
        booking.Status = BookingStatus.Declined;
        db.Audit("booking.declined", null, "booking", booking.Id);
        return SaveAsync(db, booking, cancellationToken);
    }

    private static async Task<bool> SaveAsync(BookingsDbContext db, Booking booking, CancellationToken cancellationToken)
    {
        try
        {
            await db.SaveChangesAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateConcurrencyException)
        {
            await db.Entry(booking).ReloadAsync(cancellationToken);
            return false;
        }
    }
}
