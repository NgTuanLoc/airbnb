using System.Diagnostics;

namespace Airbnb.Messaging;

// Spans for relaying and handling a message, parented on the trace that published it (the outbox row keeps its
// traceparent, sent as a header). ServiceDefaults listens to SourceName.
public static class MessagingTelemetry
{
    public const string SourceName = "Airbnb.Messaging";
    public const string TraceParentHeader = "traceparent";

    internal static readonly ActivitySource Source = new(SourceName);
}
