using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Airbnb.Api.Tests.Bookings;
using Airbnb.Api.Tests.Infrastructure;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace Airbnb.Api.Tests.Admin;

// GET /api/admin/income: the API's clock is set to 2026-01-15 23:30 UTC, so each test's booking is made then; a fresh
// room per test (listingId) keeps other tests' bookings out.
public sealed class AdminIncomeTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private readonly MutableTimeProvider _clock = new(new DateTimeOffset(2026, 1, 15, 23, 30, 0, TimeSpan.Zero));

    private WebApplicationFactory<Program> Factory() => BookingRequests.Factory(infrastructure).WithAdminKey()
        .WithWebHostBuilder(builder => builder.ConfigureTestServices(services => services.AddSingleton<TimeProvider>(_clock)));

    // Two nights at 100 in a fresh host's room: 303 in all, 28 of it the service fee.
    private static async Task<(string ListingId, string Title, string BookingId, string GuestToken)> BookTwoNightsAsync(HttpClient client)
    {
        var host = await AuthHelpers.RegisterAsync(client);
        var title = $"Income room {Guid.NewGuid():N}";
        var listingId = await BookingRequests.HostListingAsync(client, host.Token, pricePerNight: 100, title: title);
        var (token, _, _) = await AuthHelpers.RegisterAsync(client);
        using var response = await BookingRequests.BookAsync(client, token, BookingRequests.Stay(listingId, BookingRequests.RandomMonth(), 2));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var bookingId = (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("data").GetProperty("id").GetString()!;
        return (listingId, title, bookingId, token);
    }

    private static async Task<JsonElement> IncomeAsync(HttpClient client, string query)
    {
        using var response = await AdminRequests.GetAsync(client, $"/api/admin/income?{query}");
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        Assert.True(response.IsSuccessStatusCode, $"{(int)response.StatusCode} {body}");
        return body.GetProperty("data");
    }

    [Fact]
    public async Task A_booking_counts_on_its_local_day()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var booked = await BookTwoNightsAsync(client);

        // 23:30 UTC on January 15 is 08:30 on January 16 in Tokyo.
        var report = await IncomeAsync(client, $"from=2026-01-15T00:00:00Z&to=2026-01-17T00:00:00Z&timeZone=Asia/Tokyo&listingId={booked.ListingId}");

        var series = report.GetProperty("series");
        Assert.Equal(["2026-01-15", "2026-01-16", "2026-01-17"], series.EnumerateArray().Select(bucket => bucket.GetProperty("start").GetString()));
        Assert.Equal((303m, 28m, 1), (series[1].GetProperty("grossBookings").GetDecimal(), series[1].GetProperty("serviceFees").GetDecimal(), series[1].GetProperty("confirmedBookings").GetInt32()));
        var totals = report.GetProperty("totals");
        Assert.Equal((303m, 2), (totals.GetProperty("grossBookings").GetDecimal(), totals.GetProperty("nights").GetInt32()));
        Assert.Equal(booked.Title, report.GetProperty("topListings")[0].GetProperty("title").GetString());
    }

    [Fact]
    public async Task A_cancelled_booking_is_not_income()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var booked = await BookTwoNightsAsync(client);
        using (var cancel = await HostListingRequests.SendAsync(client, HttpMethod.Post, $"/api/bookings/{booked.BookingId}/cancel", booked.GuestToken))
        {
            Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);
        }

        var report = await IncomeAsync(client, $"from=2026-01-15T00:00:00Z&to=2026-01-17T00:00:00Z&listingId={booked.ListingId}");

        var totals = report.GetProperty("totals");
        Assert.Equal((0, 0m, 1), (totals.GetProperty("confirmedBookings").GetInt32(), totals.GetProperty("grossBookings").GetDecimal(), totals.GetProperty("cancelledBookings").GetInt32()));
    }

    [Theory]
    [InlineData("from=2026-01-02T00:00:00Z&to=2026-01-01T00:00:00Z", "from must be before to")]
    [InlineData("from=2025-01-01T00:00:00Z&to=2026-02-06T00:00:00Z", "The range is at most 400 days")]
    [InlineData("from=2026-01-01T00:00:00Z&to=2026-01-02T00:00:00Z&timeZone=Mars/Olympus", "Unknown time zone: Mars/Olympus")]
    [InlineData("from=2026-01-01T00:00:00Z&to=2026-01-02T00:00:00Z&interval=year", "interval is day, week or month")]
    public async Task Refused_ranges(string query, string reason)
    {
        await using var factory = new ApiFactory(infrastructure, withMessaging: false).WithAdminKey();
        using var client = factory.CreateClient();

        using var response = await AdminRequests.GetAsync(client, $"/api/admin/income?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(Envelope.Error(response, reason), await response.Content.ReadAsStringAsync(Ct));
    }
}
