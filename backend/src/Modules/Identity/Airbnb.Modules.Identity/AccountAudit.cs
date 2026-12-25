using Airbnb.Messaging;
using Airbnb.Modules.Identity.Data;

namespace Airbnb.Modules.Identity;

// The audit trail's account events (docs/superpowers/specs/2026-12-25-audit-trail-design.md): the user is both who acted
// and what it was about. Added to the context's outbox, so each commits with the change it records.
internal static class AccountAudit
{
    internal const string Password = "password";

    // method: Password or a provider's key; ip: the browser's address, for sign-ins.
    internal static void AuditAccount(this IdentityDbContext db, string action, string userId, string? method = null, string? ip = null)
    {
        var details = new Dictionary<string, string>();
        if (method is not null)
        {
            details["method"] = method;
        }
        if (ip is not null)
        {
            details["ip"] = ip;
        }
        db.Audit(action, userId, "user", userId, details);
    }
}
