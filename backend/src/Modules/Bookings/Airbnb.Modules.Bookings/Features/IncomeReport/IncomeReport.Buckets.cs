using System.Diagnostics.CodeAnalysis;

namespace Airbnb.Modules.Bookings;

internal static partial class IncomeReport
{
    internal const string Day = "day";
    internal const string Week = "week";
    internal const string Month = "month";
    private const int TopListingCount = 10;

    // IANA names only (America/New_York, UTC): the browser sends them, and the audit service hands the same name to
    // Postgres, which knows no Windows names.
    internal static bool TryFindZone(string id, [NotNullWhen(true)] out TimeZoneInfo? zone)
    {
        zone = null;
        return TimeZoneInfo.TryConvertIanaIdToWindowsId(id, out _) && TimeZoneInfo.TryFindSystemTimeZoneById(id, out zone);
    }

    // Buckets go by local date, never by adding hours, so a day on a daylight-saving change is still one day. They run
    // from the bucket holding `from` to the last one starting before `to`, empty ones included.
    internal static IncomeReportDto Build(
        IReadOnlyList<IncomeRow> rows, int cancelledBookings, DateTimeOffset from, DateTimeOffset to, TimeZoneInfo zone, string interval)
    {
        DateOnly Local(DateTimeOffset instant) => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(instant, zone).DateTime);
        DateOnly Start(DateOnly date) => interval switch
        {
            Week => date.AddDays(-(((int)date.DayOfWeek + 6) % 7)),
            Month => new DateOnly(date.Year, date.Month, 1),
            _ => date,
        };
        DateOnly Next(DateOnly start) => interval switch
        {
            Week => start.AddDays(7),
            Month => start.AddMonths(1),
            _ => start.AddDays(1),
        };

        var byBucket = rows.ToLookup(row => Start(Local(row.CreatedAt)));
        var series = Starts(Start(Local(from)), Local(to.AddTicks(-1)), Next)
            .Select(start => new IncomeBucketDto(start, byBucket[start].Sum(row => row.Total), byBucket[start].Sum(row => row.ServiceFee), byBucket[start].Count()))
            .ToList();
        var totals = new IncomeTotalsDto(rows.Sum(row => row.Total), rows.Sum(row => row.ServiceFee), rows.Count, rows.Sum(row => row.Nights), cancelledBookings);
        var top = rows.GroupBy(row => row.ListingId)
            .Select(room => new TopListingDto(room.Key, room.MaxBy(row => row.CreatedAt)!.ListingTitle, room.Sum(row => row.Total), room.Count(), room.Sum(row => row.Nights)))
            .OrderByDescending(room => room.GrossBookings)
            .ThenBy(room => room.ListingId, StringComparer.Ordinal)
            .Take(TopListingCount)
            .ToList();
        return new IncomeReportDto(totals, series, top);
    }

    private static IEnumerable<DateOnly> Starts(DateOnly first, DateOnly last, Func<DateOnly, DateOnly> next)
    {
        for (var start = first; start <= last; start = next(start))
        {
            yield return start;
        }
    }
}
