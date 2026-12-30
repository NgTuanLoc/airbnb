using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;

namespace Airbnb.Modules.Reviews;

internal static partial class GetReviewSummary
{
    internal static void Map(IEndpointRouteBuilder api) =>
        api.MapGet("/reviews/summary", async ([AsParameters] Query query, Handler handler, CancellationToken cancellationToken) =>
            TypedResults.Ok(await handler.HandleAsync(query, cancellationToken)));
}
