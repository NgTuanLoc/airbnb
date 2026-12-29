using Airbnb.Modules.Bookings.Data;
using Airbnb.SharedKernel;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.Modules.Bookings;

// The operator console's occupancy: every confirmed stay with a night in [from, to), so it can count the nights booked
// per room and city.
internal static partial class AdminStays
{
    internal static void Map(IEndpointRouteBuilder admin) =>
        admin.MapGet("/stays", async Task<Results<Ok<ApiResponse<IReadOnlyList<AdminStayDto>>>, BadRequest<ApiResponse<object>>>> (
            [AsParameters] Query query, BookingsDbContext db, CancellationToken cancellationToken) =>
        {
            if (Refusal(query) is { } reason)
            {
                return TypedResults.BadRequest(ApiResponse.Fail(reason));
            }

            // ponytail: unpaged, bounded by the 92 nights; aggregate per room in SQL if thousands of rooms ever read it.
            IReadOnlyList<AdminStayDto> stays = await db.Bookings
                .AsNoTracking()
                .Where(b => b.Status == BookingStatus.Confirmed && b.CheckIn < query.To && b.CheckOut > query.From)
                .OrderBy(b => b.ListingId)
                .ThenBy(b => b.CheckIn)
                .Select(b => new AdminStayDto(b.ListingId, b.CheckIn, b.CheckOut))
                .ToListAsync(cancellationToken);
            return TypedResults.Ok(ApiResponse.Ok(stays));
        });
}
