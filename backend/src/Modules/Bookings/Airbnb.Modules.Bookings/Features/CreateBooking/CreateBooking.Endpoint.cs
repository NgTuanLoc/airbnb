using System.Security.Claims;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;

namespace Airbnb.Modules.Bookings;

internal static partial class CreateBooking
{
    internal static void Map(IEndpointRouteBuilder api) =>
        api.MapPost("/bookings", (Command command, ClaimsPrincipal user, Handler handler, CancellationToken cancellationToken) =>
                handler.HandleAsync(command, user, cancellationToken))
            .RequireAuthorization();
}
