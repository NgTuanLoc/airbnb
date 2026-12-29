using Airbnb.Modules.Bookings.Data;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;

namespace Airbnb.Modules.Bookings;

internal static partial class AdminBookings
{
    internal static void Map(IEndpointRouteBuilder admin) =>
        admin.MapGet("/bookings", async ([AsParameters] Query query, BookingsDbContext db, CancellationToken cancellationToken) =>
            TypedResults.Ok(await ListAsync(db, query, cancellationToken)));
}
