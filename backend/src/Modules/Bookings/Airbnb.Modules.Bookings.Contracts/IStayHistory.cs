namespace Airbnb.Modules.Bookings.Contracts;

// A guest's booking as other modules may know it: where, whether it went ahead, and the day it ended.
public sealed record GuestStay(string ListingId, bool IsConfirmed, DateOnly CheckOut);

// Reviews asks it whether a guest stayed (only a guest whose stay ended may review it).
public interface IStayHistory
{
    // Null when the booking doesn't exist or isn't the guest's.
    Task<GuestStay?> FindAsync(string bookingId, string guestId, CancellationToken cancellationToken);
}
