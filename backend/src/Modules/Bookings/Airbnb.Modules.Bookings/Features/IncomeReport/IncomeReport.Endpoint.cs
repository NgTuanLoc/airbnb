using Airbnb.Modules.Bookings.Data;
using Airbnb.SharedKernel;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.Modules.Bookings;

// The operator console's income: bookings confirmed now, on the day they were made (a cancelled booking was refunded in
// full), with the bookings cancelled in the range counted apart.
internal static partial class IncomeReport
{
    internal static void Map(IEndpointRouteBuilder admin) =>
        admin.MapGet("/income", async Task<Results<Ok<ApiResponse<IncomeReportDto>>, BadRequest<ApiResponse<object>>>> (
            [AsParameters] Query query, BookingsDbContext db, CancellationToken cancellationToken) =>
        {
            if (Refusal(query, out var zone) is { } reason)
            {
                return TypedResults.BadRequest(ApiResponse.Fail(reason));
            }

            // Npgsql writes only UTC instants to timestamptz.
            var from = query.From.ToUniversalTime();
            var to = query.To.ToUniversalTime();
            var bookings = db.Bookings.AsNoTracking();
            if (query.ListingId is { } listingId)
            {
                bookings = bookings.Where(b => b.ListingId == listingId);
            }
            // ponytail: groups in .NET, fine for thousands of bookings in a range; date_trunc(... AT TIME ZONE) in SQL past that.
            var rows = await bookings
                .Where(b => b.Status == BookingStatus.Confirmed && b.CreatedAt >= from && b.CreatedAt < to)
                .Select(b => new IncomeRow(b.ListingId, b.ListingTitle, b.CreatedAt, b.Total, b.ServiceFee, b.Nights))
                .ToListAsync(cancellationToken);
            var cancelled = await bookings.CountAsync(b => b.CancelledAt >= from && b.CancelledAt < to, cancellationToken);
            return TypedResults.Ok(ApiResponse.Ok(Build(rows, cancelled, from, to, zone!, query.Interval)));
        });
}
