using Airbnb.Modules.Identity.Data;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;

namespace Airbnb.Modules.Identity;

internal static partial class AdminAccounts
{
    internal static void Map(IEndpointRouteBuilder admin) =>
        admin.MapGet("/accounts", async ([AsParameters] Query query, IdentityDbContext db, CancellationToken cancellationToken) =>
            TypedResults.Ok(await ListAsync(db, query, cancellationToken)));
}
