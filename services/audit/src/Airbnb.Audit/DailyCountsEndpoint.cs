using Airbnb.Audit.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.Audit;

public sealed record DailyCountDto(DateOnly Date, string Action, int Count);

// How many of each action happened on each day in a time zone, for the operator console's activity chart: one row per
// day and action that has entries, by date then action. Counted by the database: the trail is the big table.
internal static class DailyCountsEndpoint
{
    private const int MaxDays = 400;

    public static void MapDailyCounts(this IEndpointRouteBuilder app) =>
        app.MapGet("/entries/daily", async (
                [FromHeader(Name = ServiceKey.Header)] string? key,
                DateTimeOffset from, DateTimeOffset to, string? timeZone,
                AuditDbContext db, IConfiguration configuration, CancellationToken cancellationToken) =>
            {
                if (ServiceKey.Check(configuration, key) is { } refusal)
                {
                    return refusal;
                }
                var zone = timeZone ?? "UTC";
                if (Refusal(from, to, zone) is { } reason)
                {
                    return TypedResults.BadRequest(reason);
                }

                // Npgsql writes only UTC instants to timestamptz; Postgres turns each into its local day.
                var counts = await db.Database.SqlQuery<DailyCountDto>($"""
                    SELECT ("OccurredAt" AT TIME ZONE {zone})::date AS "Date", "Action", count(*)::int AS "Count"
                    FROM audit_entries
                    WHERE "OccurredAt" >= {from.ToUniversalTime()} AND "OccurredAt" < {to.ToUniversalTime()}
                    GROUP BY 1, 2
                    ORDER BY 1, 2
                    """).ToListAsync(cancellationToken);
                return TypedResults.Ok(counts);
            })
            .Produces<List<DailyCountDto>>()
            .Produces<string>(StatusCodes.Status400BadRequest)
            .Produces(StatusCodes.Status401Unauthorized);

    // The API's income report refuses the same ranges. IANA names only: Postgres knows no Windows names.
    private static string? Refusal(DateTimeOffset from, DateTimeOffset to, string timeZone)
    {
        if (from >= to)
        {
            return "from must be before to";
        }
        if (to - from > TimeSpan.FromDays(MaxDays))
        {
            return $"The range is at most {MaxDays} days";
        }
        return TimeZoneInfo.TryConvertIanaIdToWindowsId(timeZone, out _) ? null : $"Unknown time zone: {timeZone}";
    }
}
