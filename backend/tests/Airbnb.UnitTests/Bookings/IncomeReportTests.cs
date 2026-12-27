using System.Globalization;
using Airbnb.Modules.Bookings;

namespace Airbnb.UnitTests.Bookings;

// The income report's arithmetic: buckets by local date in the operator's time zone, totals and the top rooms.
public sealed class IncomeReportTests
{
    private static readonly TimeZoneInfo Utc = TimeZoneInfo.Utc;

    private static TimeZoneInfo Zone(string id) => TimeZoneInfo.FindSystemTimeZoneById(id);

    private static DateTimeOffset At(string instant) => DateTimeOffset.Parse(instant, CultureInfo.InvariantCulture);

    private static IncomeRow Row(string at, decimal total = 303, string listingId = "l1", decimal fee = 28, int nights = 2) =>
        new(listingId, $"Room {listingId}", At(at), total, fee, nights);

    private static DateOnly[] Starts(IncomeReportDto report) => [.. report.Series.Select(bucket => bucket.Start)];

    [Fact]
    public void Buckets_run_from_the_one_holding_from_to_the_last_starting_before_to_with_zeros()
    {
        var report = IncomeReport.Build([], 0, At("2026-06-01T00:00Z"), At("2026-06-04T00:00Z"), Utc, "day");

        Assert.Equal([new(2026, 6, 1), new(2026, 6, 2), new(2026, 6, 3)], Starts(report));
        Assert.All(report.Series, bucket => Assert.Equal((0m, 0m, 0), (bucket.GrossBookings, bucket.ServiceFees, bucket.ConfirmedBookings)));
    }

    [Fact]
    public void A_booking_falls_on_its_local_day()
    {
        // 03:00Z on June 2 is 23:00 on June 1 in New York.
        var report = IncomeReport.Build([Row("2026-06-02T03:00Z")], 0, At("2026-06-01T04:00Z"), At("2026-06-03T04:00Z"), Zone("America/New_York"), "day");

        Assert.Equal([new(2026, 6, 1), new(2026, 6, 2)], Starts(report));
        Assert.Equal((303m, 0m), (report.Series[0].GrossBookings, report.Series[1].GrossBookings));
    }

    [Fact]
    public void A_day_on_a_daylight_saving_change_is_one_bucket()
    {
        // New York's clocks go forward on 2026-03-08: that day has 23 hours, and both bookings fall in it.
        var report = IncomeReport.Build([Row("2026-03-08T05:30Z"), Row("2026-03-09T03:30Z")], 0,
            At("2026-03-07T05:00Z"), At("2026-03-10T04:00Z"), Zone("America/New_York"), "day");

        Assert.Equal([new(2026, 3, 7), new(2026, 3, 8), new(2026, 3, 9)], Starts(report));
        Assert.Equal((0m, 606m, 0m), (report.Series[0].GrossBookings, report.Series[1].GrossBookings, report.Series[2].GrossBookings));
    }

    [Fact]
    public void Weeks_start_on_monday_and_months_on_the_first()
    {
        var weeks = IncomeReport.Build([], 0, At("2026-06-03T00:00Z"), At("2026-06-17T00:00Z"), Utc, "week");
        var months = IncomeReport.Build([], 0, At("2026-06-15T00:00Z"), At("2026-08-02T00:00Z"), Utc, "month");

        Assert.Equal([new(2026, 6, 1), new(2026, 6, 8), new(2026, 6, 15)], Starts(weeks));
        Assert.Equal([new(2026, 6, 1), new(2026, 7, 1), new(2026, 8, 1)], Starts(months));
    }

    [Fact]
    public void Totals_and_the_top_ten_rooms_by_gross()
    {
        IncomeRow[] rows =
        [
            .. Enumerable.Range(1, 11).Select(i => Row("2026-06-01T12:00Z", total: 100 * i, listingId: $"l{i}", fee: i, nights: 1)),
            Row("2026-06-01T13:00Z", total: 50, listingId: "l11", fee: 1, nights: 3),
        ];

        var report = IncomeReport.Build(rows, cancelledBookings: 2, At("2026-06-01T00:00Z"), At("2026-06-02T00:00Z"), Utc, "day");

        Assert.Equal(new IncomeTotalsDto(6650m, 67m, 12, 14, 2), report.Totals);
        Assert.Equal(10, report.TopListings.Count);
        Assert.Equal(new TopListingDto("l11", "Room l11", 1150m, 2, 4), report.TopListings[0]);
        Assert.Equal("l2", report.TopListings[^1].ListingId);
    }

    [Theory]
    [InlineData("UTC", true)]
    [InlineData("America/New_York", true)]
    [InlineData("Eastern Standard Time", false)] // a Windows name: the database knows only IANA names
    [InlineData("Mars/Olympus", false)]
    public void Only_iana_time_zones_are_known(string id, bool known) =>
        Assert.Equal(known, IncomeReport.TryFindZone(id, out _));
}
