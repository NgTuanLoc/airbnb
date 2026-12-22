using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;

namespace Airbnb.Modules.Bookings;

internal static partial class GetQuote
{
    // A missing date reads as a malformed one and a missing guest count as none, each with its own message.
    internal static void Map(IEndpointRouteBuilder api) =>
        api.MapGet("/listings/{id}/quote", (string id, string? checkIn, string? checkOut, int? guests, Handler handler, CancellationToken cancellationToken) =>
            handler.HandleAsync(id, checkIn ?? "", checkOut ?? "", guests ?? 0, cancellationToken));
}
