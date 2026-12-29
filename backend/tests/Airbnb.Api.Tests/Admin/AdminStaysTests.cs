using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Airbnb.Api.Tests.Bookings;
using Airbnb.Api.Tests.Infrastructure;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Airbnb.Api.Tests.Admin;

// GET /api/admin/stays: the confirmed stays with a night in a range. Each test books a fresh host's room in a month no
// other booking takes, and reads only that room's stays.
public sealed class AdminStaysTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private WebApplicationFactory<Program> Factory() => BookingRequests.Factory(infrastructure).WithAdminKey();

    // Two nights from `checkIn` in a fresh host's room: the booking's id, the room and the guest's token.
    private static async Task<(string BookingId, string ListingId, string GuestToken)> BookTwoNightsAsync(HttpClient client, DateOnly checkIn)
    {
        var host = await AuthHelpers.RegisterAsync(client);
        var listingId = await BookingRequests.HostListingAsync(client, host.Token, pricePerNight: 100, title: $"Stay room {Guid.NewGuid():N}");
        var (token, _, _) = await AuthHelpers.RegisterAsync(client);
        using var response = await BookingRequests.BookAsync(client, token, BookingRequests.Stay(listingId, checkIn, 2));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var id = (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("data").GetProperty("id").GetString()!;
        return (id, listingId, token);
    }

    // The room's stays in [from, to), as "checkIn/checkOut".
    private static async Task<string[]> StaysAsync(HttpClient client, string listingId, DateOnly from, DateOnly to)
    {
        using var response = await AdminRequests.GetAsync(client, $"/api/admin/stays?from={Day(from)}&to={Day(to)}");
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        Assert.True(response.IsSuccessStatusCode, $"{(int)response.StatusCode} {body}");
        return [.. body.GetProperty("data").EnumerateArray()
            .Where(stay => stay.GetProperty("listingId").GetString() == listingId)
            .Select(stay => $"{stay.GetProperty("checkIn").GetString()}/{stay.GetProperty("checkOut").GetString()}")];
    }

    private static string Day(DateOnly date) => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    [Fact]
    public async Task A_confirmed_stay_shows_in_ranges_it_has_a_night_in()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var checkIn = BookingRequests.RandomMonth();
        var (_, listingId, _) = await BookTwoNightsAsync(client, checkIn);
        var stay = $"{Day(checkIn)}/{Day(checkIn.AddDays(2))}";

        Assert.Equal([stay], await StaysAsync(client, listingId, checkIn.AddDays(1), checkIn.AddDays(2)));
        Assert.Equal([stay], await StaysAsync(client, listingId, checkIn.AddDays(-30), checkIn.AddDays(1)));
        // The check-out day is free.
        Assert.Empty(await StaysAsync(client, listingId, checkIn.AddDays(2), checkIn.AddDays(3)));
        Assert.Empty(await StaysAsync(client, listingId, checkIn.AddDays(-1), checkIn));
    }

    [Fact]
    public async Task A_cancelled_stay_does_not_show()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var checkIn = BookingRequests.RandomMonth();
        var (bookingId, listingId, guestToken) = await BookTwoNightsAsync(client, checkIn);
        using (var cancel = await HostListingRequests.SendAsync(client, HttpMethod.Post, $"/api/bookings/{bookingId}/cancel", guestToken))
        {
            Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);
        }

        Assert.Empty(await StaysAsync(client, listingId, checkIn, checkIn.AddDays(2)));
    }

    [Theory]
    [InlineData("from=2026-01-02&to=2026-01-02", "from must be before to")]
    [InlineData("from=2026-01-01&to=2026-04-04", "The range is at most 92 nights")]
    public async Task Refused_ranges(string query, string reason)
    {
        await using var factory = new ApiFactory(infrastructure, withMessaging: false).WithAdminKey();
        using var client = factory.CreateClient();

        using var response = await AdminRequests.GetAsync(client, $"/api/admin/stays?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(Envelope.Error(response, reason), await response.Content.ReadAsStringAsync(Ct));
    }
}
