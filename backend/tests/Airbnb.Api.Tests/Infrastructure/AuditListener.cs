using System.Text.Json;
using Airbnb.Api.Tests.Bookings;
using Airbnb.Messaging;

namespace Airbnb.Api.Tests.Infrastructure;

// What the API records for the audit trail: its AuditEvents on the "audit-events" exchange, through a throwaway queue
// bound before the test acts.
internal sealed class AuditListener(BookingEventsTests.Listener listener) : IAsyncDisposable
{
    private static readonly TimeSpan EventTimeout = TimeSpan.FromSeconds(20);

    public static async Task<AuditListener> StartAsync(InfrastructureFixture infrastructure) =>
        new(await BookingEventsTests.Listener.StartAsync(infrastructure.MessagingConnectionString, AuditEvent.Exchange));

    // A subject's events in the order they were recorded, once `expected` of them have arrived (or after the timeout).
    public Task<List<AuditEvent>> ForAsync(string subjectId, int expected, TimeSpan? timeout = null) =>
        WhereAsync(e => e.SubjectId == subjectId, expected, timeout);

    // Like ForAsync, for any condition. Events that don't match are dropped from this listener's queue.
    public async Task<List<AuditEvent>> WhereAsync(Func<AuditEvent, bool> matches, int expected, TimeSpan? timeout = null) =>
    [
        .. (await listener.EventsAsync(body => matches(Read(body)), expected, timeout ?? EventTimeout)).Select(e => Read(e.Body)),
    ];

    private static AuditEvent Read(JsonElement body) => body.Deserialize<AuditEvent>(MessageJson.Options)!;

    // Each event as "action" plus its details, e.g. "account.signed-in method=password".
    public static List<string> Describe(IEnumerable<AuditEvent> events) =>
        [.. events.Select(e => string.Join(' ', [e.Action, .. e.Details.OrderBy(d => d.Key).Select(d => $"{d.Key}={d.Value}")]))];

    public ValueTask DisposeAsync() => listener.DisposeAsync();
}
