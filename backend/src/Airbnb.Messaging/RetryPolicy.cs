namespace Airbnb.Messaging;

// How a queue retries a failed message: after each delay in turn, while ShouldRetry says so; then the error queue.
public sealed record RetryPolicy(IReadOnlyList<TimeSpan> Delays, Func<Exception, bool> ShouldRetry)
{
    // Any failure: 1 s, 3 s, 10 s, then 1, 5 and 30 minutes.
    public static RetryPolicy Long { get; } = new(
        [TimeSpan.FromSeconds(1), TimeSpan.FromSeconds(3), TimeSpan.FromSeconds(10),
         TimeSpan.FromMinutes(1), TimeSpan.FromMinutes(5), TimeSpan.FromMinutes(30)],
        _ => true);
}
