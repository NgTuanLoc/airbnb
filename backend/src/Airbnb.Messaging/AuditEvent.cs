using System.Diagnostics;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.Messaging;

// An entry for the audit trail (services/audit, spec docs/superpowers/specs/2026-12-25-audit-trail-design.md): who did
// what to which thing, and when. ActorId is the user who did it, null when the system did (a payment's outcome). Id is
// the audit service's idempotency key; TraceId finds the request's trace. Details are a few strings, never secrets,
// tokens, card data or emails.
public sealed record AuditEvent(
    Guid Id,
    string Action,
    string? ActorId,
    string SubjectType,
    string SubjectId,
    DateTimeOffset OccurredAt,
    string? TraceId,
    IReadOnlyDictionary<string, string> Details)
{
    public const string Name = "audit-event";
    public const string Exchange = "audit-events";
}

public static class AuditTrail
{
    private static readonly IReadOnlyDictionary<string, string> NoDetails = new Dictionary<string, string>();

    // Adds the entry to the context's outbox: it commits, or rolls back, with the change it describes.
    public static void Audit(this DbContext db, string action, string? actorId, string subjectType, string subjectId,
        IReadOnlyDictionary<string, string>? details = null) =>
        db.Publish(new AuditEvent(Guid.CreateVersion7(), action, actorId, subjectType, subjectId, DateTimeOffset.UtcNow,
            Activity.Current?.TraceId.ToString(), details ?? NoDetails));

    // Once per app that audits: AuditEvent goes to the "audit-events" exchange.
    public static MessagingBuilder PublishAuditEvents(this MessagingBuilder messaging) =>
        messaging.PublishToExchange<AuditEvent>(AuditEvent.Name, AuditEvent.Exchange);
}
