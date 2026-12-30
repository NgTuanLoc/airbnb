using Airbnb.Modules.Bookings.Contracts;
using Airbnb.Modules.Bookings.Data;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.Modules.Bookings;

internal sealed class StayHistory(BookingsDbContext db) : IStayHistory
{
    public Task<GuestStay?> FindAsync(string bookingId, string guestId, CancellationToken cancellationToken) =>
        db.Bookings.AsNoTracking()
            .Where(b => b.Id == bookingId && b.GuestId == guestId)
            .Select(b => new GuestStay(b.ListingId, b.Status == BookingStatus.Confirmed, b.CheckOut))
            .FirstOrDefaultAsync(cancellationToken);
}
