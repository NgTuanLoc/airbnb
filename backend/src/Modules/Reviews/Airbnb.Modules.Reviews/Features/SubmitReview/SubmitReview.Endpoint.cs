using System.Security.Claims;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;

namespace Airbnb.Modules.Reviews;

internal static partial class SubmitReview
{
    internal static void Map(IEndpointRouteBuilder api) =>
        api.MapPost("/reviews", (Command command, ClaimsPrincipal user, Handler handler, CancellationToken cancellationToken) =>
                handler.HandleAsync(command, user, cancellationToken))
            .RequireAuthorization();
}
