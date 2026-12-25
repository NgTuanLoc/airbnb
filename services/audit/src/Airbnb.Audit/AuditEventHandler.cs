using Airbnb.Audit.Data;
using Airbnb.Messaging;

namespace Airbnb.Audit;

// Every app's audit events, from the "audit-events" exchange. A repeat delivery changes nothing (the event's id).
internal sealed class AuditEventHandler(AuditDbContext db) : IMessageHandler<AuditEvent>
{
    public Task HandleAsync(AuditEvent message, CancellationToken cancellationToken) => db.RecordAsync(message, cancellationToken);
}
