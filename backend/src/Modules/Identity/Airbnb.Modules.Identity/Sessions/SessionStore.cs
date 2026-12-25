using Airbnb.Modules.Identity.Data;

namespace Airbnb.Modules.Identity;

internal static class SessionStore
{
    // Starts a session for a saved user and returns what the caller hands to the browser. Every sign-in comes through here,
    // so this records it for the audit trail: how (Password or a provider's key) and from where.
    internal static async Task<AuthSessionDto> StartAsync(IdentityDbContext db, User user, TimeProvider time, string method, string? ip, CancellationToken cancellationToken)
    {
        var token = SessionTokens.NewToken();
        var now = time.GetUtcNow();
        var session = new Session
        {
            TokenHash = SessionTokens.Hash(token),
            UserId = user.Id,
            CreatedAt = now,
            ExpiresAt = now + SessionTokens.Lifetime,
        };
        db.Sessions.Add(session);
        db.AuditAccount("account.signed-in", user.Id, method, ip);
        await db.SaveChangesAsync(cancellationToken);
        return new AuthSessionDto(UserDto.From(user), token, session.ExpiresAt);
    }

    // The browser's address (forwarded by the Next.js server) as people know it: a dual-stack socket reports IPv4 clients
    // IPv4-mapped.
    internal static string? ClientIp(Microsoft.AspNetCore.Http.HttpContext context) =>
        context.Connection.RemoteIpAddress is { } ip ? (ip.IsIPv4MappedToIPv6 ? ip.MapToIPv4() : ip).ToString() : null;

    // The raw token in an "Authorization: Bearer <token>" header, or null.
    internal static string? BearerToken(Microsoft.AspNetCore.Http.HttpRequest request)
    {
        var header = request.Headers.Authorization.ToString();
        const string prefix = "Bearer ";
        if (!header.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }
        var token = header[prefix.Length..].Trim();
        return token.Length > 0 ? token : null;
    }
}
