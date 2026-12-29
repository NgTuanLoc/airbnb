using Airbnb.Modules.Bookings.Data;
using Airbnb.SharedKernel;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.Modules.Bookings;

// The operator console's bookings, newest first.
internal static partial class AdminBookings
{
    internal static Task<ApiResponse<IReadOnlyList<AdminBookingDto>>> ListAsync(BookingsDbContext db, Query query, CancellationToken cancellationToken) =>
        Filter(db.Bookings.AsNoTracking(), query)
            .OrderByDescending(b => b.CreatedAt)
            .ThenByDescending(b => b.Id)
            .Select(AdminBookingDto.Projection)
            .ToPageAsync(query.Page, query.Limit, cancellationToken);

    private static IQueryable<Booking> Filter(IQueryable<Booking> bookings, Query query)
    {
        if (query.Status is { } status)
        {
            bookings = bookings.Where(b => b.Status == status);
        }

        if (!string.IsNullOrEmpty(query.ListingId))
        {
            bookings = bookings.Where(b => b.ListingId == query.ListingId);
        }

        if (!string.IsNullOrEmpty(query.GuestId))
        {
            bookings = bookings.Where(b => b.GuestId == query.GuestId);
        }

        if (query.CheckIn is { } checkIn)
        {
            bookings = bookings.Where(b => b.CheckIn == checkIn);
        }

        var ids = IdListAttribute.Parse(query.Ids);
        if (ids.Length > 0)
        {
            bookings = bookings.Where(b => ids.Contains(b.Id));
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim().ToLowerInvariant();
#pragma warning disable CA1862 // EF translates ToLower() to SQL lower() and Contains to a literal match (% and _ aren't wildcards); a StringComparison has no SQL translation.
            bookings = bookings.Where(b => b.GuestName.ToLower().Contains(term) || b.GuestEmail.ToLower().Contains(term) || b.ListingTitle.ToLower().Contains(term));
#pragma warning restore CA1862
        }

        return bookings;
    }
}
