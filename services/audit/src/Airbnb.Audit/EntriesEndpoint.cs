using System.Text.Json;
using Airbnb.Audit.Data;
using Airbnb.Messaging;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.Audit;

public sealed record AuditEntryDto(
    Guid Id,
    string Action,
    string? ActorId,
    string SubjectType,
    string SubjectId,
    DateTimeOffset OccurredAt,
    DateTimeOffset RecordedAt,
    string? TraceId,
    IReadOnlyDictionary<string, string> Details);

internal static class EntriesEndpoint
{
    private const int DefaultLimit = 50;
    private const int MaxLimit = 200;

    // The trail, newest first: every filter given must match. `before` pages back by time.
    public static void MapEntries(this IEndpointRouteBuilder app) =>
        app.MapGet("/entries", async (
                [FromHeader(Name = ServiceKey.Header)] string? key,
                string? subjectType, string? subjectId, string? actorId, string? action, DateTimeOffset? before, int? limit,
                AuditDbContext db, IConfiguration configuration, CancellationToken cancellationToken) =>
            {
                if (ServiceKey.Check(configuration, key) is { } refusal)
                {
                    return refusal;
                }
                if (limit is < 1 or > MaxLimit)
                {
                    return TypedResults.BadRequest($"limit must be 1 to {MaxLimit}");
                }

                var entries = db.Entries.AsNoTracking();
                if (subjectType is not null)
                {
                    entries = entries.Where(e => e.SubjectType == subjectType);
                }
                if (subjectId is not null)
                {
                    entries = entries.Where(e => e.SubjectId == subjectId);
                }
                if (actorId is not null)
                {
                    entries = entries.Where(e => e.ActorId == actorId);
                }
                if (action is not null)
                {
                    entries = entries.Where(e => e.Action == action);
                }
                if (before is { } cursor)
                {
                    var instant = cursor.ToUniversalTime();
                    entries = entries.Where(e => e.OccurredAt < instant);
                }
                var page = await entries.OrderByDescending(e => e.OccurredAt).ThenByDescending(e => e.Id)
                    .Take(limit ?? DefaultLimit)
                    .ToListAsync(cancellationToken);
                return TypedResults.Ok(page.Select(e => new AuditEntryDto(e.Id, e.Action, e.ActorId, e.SubjectType, e.SubjectId,
                    e.OccurredAt, e.RecordedAt, e.TraceId,
                    JsonSerializer.Deserialize<Dictionary<string, string>>(e.Details, MessageJson.Options)!)).ToList());
            })
            .Produces<List<AuditEntryDto>>()
            .Produces<string>(StatusCodes.Status400BadRequest)
            .Produces(StatusCodes.Status401Unauthorized);
}
