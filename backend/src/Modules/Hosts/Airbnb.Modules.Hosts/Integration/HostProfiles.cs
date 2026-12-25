using Airbnb.Modules.Hosts.Contracts;
using Airbnb.Modules.Hosts.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Hybrid;

namespace Airbnb.Modules.Hosts;

internal sealed class HostProfiles(HostsDbContext db, HybridCache cache, TimeProvider time) : IHostProfiles
{
    // A new host's profile, as the frontend's mock made it: the default avatar (a gradient, nobody's face), not a
    // superhost, every message answered.
    internal const string DefaultAvatar = "https://images.unsplash.com/photo-1557682224-5b8590cd9ec5?w=200&h=200&fit=crop&q=80";

    public async Task EnsureAsync(string userId, string name, CancellationToken cancellationToken)
    {
        var joinedYear = time.GetUtcNow().Year;
        // One statement, so two first listings at once still make one profile.
        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO hosts.hosts ("Id", "Name", "Avatar", "IsSuperhost", "ResponseRate", "JoinedYear")
            VALUES ({userId}, {name}, {DefaultAvatar}, false, 100, {joinedYear})
            ON CONFLICT ("Id") DO NOTHING
            """,
            cancellationToken);
        // GetHost may have cached the 404 from before.
        await cache.RemoveAsync(GetHost.CacheKey(userId), cancellationToken);
    }
}
