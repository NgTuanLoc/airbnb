using System.Security.Claims;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;

namespace Airbnb.Modules.Wishlists;

internal static partial class MyWishlists
{
    internal static void Map(IEndpointRouteBuilder api)
    {
        var wishlists = api.MapGroup("/wishlists").RequireAuthorization();
        wishlists.MapGet("", (ClaimsPrincipal user, Handler handler, CancellationToken cancellationToken) =>
            handler.ListAsync(user, cancellationToken));
        wishlists.MapPost("", (NewWishlist request, ClaimsPrincipal user, Handler handler, CancellationToken cancellationToken) =>
            handler.CreateAsync(request, user, cancellationToken));
        wishlists.MapGet("/{id}", (string id, ClaimsPrincipal user, Handler handler, CancellationToken cancellationToken) =>
            handler.GetAsync(id, user, cancellationToken));
        wishlists.MapPost("/{id}/listings", (string id, SavedListing request, ClaimsPrincipal user, Handler handler, CancellationToken cancellationToken) =>
            handler.SaveAsync(id, request, user, cancellationToken));
        wishlists.MapDelete("/saved/{listingId}", (string listingId, ClaimsPrincipal user, Handler handler, CancellationToken cancellationToken) =>
            handler.UnsaveAsync(listingId, user, cancellationToken));
    }
}
