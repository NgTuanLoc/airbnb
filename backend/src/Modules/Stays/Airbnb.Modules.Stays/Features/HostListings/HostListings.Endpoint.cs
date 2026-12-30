using System.Security.Claims;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;

namespace Airbnb.Modules.Stays.Listings;

internal static partial class HostListings
{
    internal static void Map(IEndpointRouteBuilder api)
    {
        var hosting = api.MapGroup("/host/listings").RequireAuthorization();
        hosting.MapGet("", (ClaimsPrincipal user, Handler handler, CancellationToken cancellationToken) =>
            handler.ListMineAsync(user, cancellationToken));
        hosting.MapGet("/{id}", (string id, ClaimsPrincipal user, Handler handler, CancellationToken cancellationToken) =>
            handler.GetMineAsync(id, user, cancellationToken));
        hosting.MapPost("", (Input input, ClaimsPrincipal user, Handler handler, CancellationToken cancellationToken) =>
            handler.CreateAsync(input, user, cancellationToken));
        hosting.MapPut("/{id}", (string id, Input input, ClaimsPrincipal user, Handler handler, CancellationToken cancellationToken) =>
            handler.UpdateAsync(id, input, user, cancellationToken));
        hosting.MapPatch("/{id}/status", (string id, StatusChange change, ClaimsPrincipal user, Handler handler, CancellationToken cancellationToken) =>
            handler.SetStatusAsync(id, change, user, cancellationToken));
    }
}
