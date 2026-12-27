using System.ComponentModel.DataAnnotations;

namespace Airbnb.Modules.Bookings;

internal static partial class IncomeReport
{
    private const int MaxDays = 400;
    private static readonly string[] Intervals = [Day, Week, Month];

    // public for the validation generator; still invisible outside the assembly because the class is internal.
    public sealed record Query(
        DateTimeOffset From,
        DateTimeOffset To,
        [property: StringLength(64)] string TimeZone = "UTC",
        [property: StringLength(8)] string Interval = Day,
        [property: StringLength(64)] string? ListingId = null);

    // Why the range is refused, or null (and the zone) when it isn't.
    private static string? Refusal(Query query, out TimeZoneInfo? zone)
    {
        zone = null;
        if (query.From >= query.To)
        {
            return "from must be before to";
        }
        if (query.To - query.From > TimeSpan.FromDays(MaxDays))
        {
            return $"The range is at most {MaxDays} days";
        }
        if (!TryFindZone(query.TimeZone, out zone))
        {
            return $"Unknown time zone: {query.TimeZone}";
        }
        return Intervals.Contains(query.Interval) ? null : "interval is day, week or month";
    }
}
