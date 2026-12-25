using Airbnb.Modules.Identity.Data;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.Modules.Identity;

internal static partial class Logout
{
    // Always 204: logging out of a missing or already-revoked session is still "logged out". Only the request that removes
    // the session records it for the audit trail.
    internal static void Map(IEndpointRouteBuilder api) =>
        api.MapPost("/auth/logout", async (HttpRequest request, IdentityDbContext db, CancellationToken cancellationToken) =>
        {
            var hash = SessionStore.BearerToken(request) is { } token ? SessionTokens.Hash(token) : null;
            if (hash is not null && await db.Sessions.SingleOrDefaultAsync(s => s.TokenHash == hash, cancellationToken) is { } session)
            {
                db.Sessions.Remove(session);
                db.AuditAccount("account.signed-out", session.UserId);
                try
                {
                    await db.SaveChangesAsync(cancellationToken);
                }
                catch (DbUpdateConcurrencyException)
                {
                    // A concurrent logout removed the session first, and recorded it.
                }
            }
            return TypedResults.NoContent();
        });
}
