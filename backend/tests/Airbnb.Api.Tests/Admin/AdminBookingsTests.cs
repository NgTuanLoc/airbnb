using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Airbnb.Api.Tests.Bookings;
using Airbnb.Api.Tests.Infrastructure;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Airbnb.Api.Tests.Admin;

// GET /api/admin/bookings: every booking, flat, newest first. Each test books a fresh host's room, so it reads only its own.
public sealed class AdminBookingsTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private WebApplicationFactory<Program> Factory() => BookingRequests.Factory(infrastructure).WithAdminKey();

    private sealed record Stay(string ListingId, string Title, string GuestToken, string GuestId, string GuestName, string GuestEmail);

    // A fresh host's room at 100 a night, and a fresh guest.
    private static async Task<Stay> StayAsync(HttpClient client)
    {
        var host = await AuthHelpers.RegisterAsync(client);
        var title = $"Admin stay {Guid.NewGuid():N}";
        var listingId = await BookingRequests.HostListingAsync(client, host.Token, pricePerNight: 100, title: title);
        var guestName = $"Guest {Guid.NewGuid():N}";
        var (token, guestId, email) = await AuthHelpers.RegisterAsync(client, guestName);
        return new Stay(listingId, title, token, guestId, guestName, email);
    }

    // Two nights in a month no other booking takes.
    private static async Task<string> BookAsync(HttpClient client, Stay stay)
    {
        using var response = await BookingRequests.BookAsync(client, stay.GuestToken, BookingRequests.Stay(stay.ListingId, BookingRequests.RandomMonth(), 2));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("data").GetProperty("id").GetString()!;
    }

    [Fact]
    public async Task A_booking_reads_flat_with_its_room_title()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var stay = await StayAsync(client);
        var id = await BookAsync(client, stay);

        var (data, _) = await AdminRequests.PageAsync(client, $"/api/admin/bookings?listingId={stay.ListingId}");

        var booking = Assert.Single(data.EnumerateArray());
        Assert.Equal(id, booking.GetProperty("id").GetString());
        Assert.Equal(stay.Title, booking.GetProperty("listingTitle").GetString());
        Assert.Equal((stay.GuestName, stay.GuestEmail), (booking.GetProperty("guestName").GetString(), booking.GetProperty("guestEmail").GetString()));
        Assert.Equal(2, booking.GetProperty("nights").GetInt32());
        Assert.Equal((100m, 75m, 28m, 303m), (booking.GetProperty("nightlyPrice").GetDecimal(), booking.GetProperty("cleaningFee").GetDecimal(),
            booking.GetProperty("serviceFee").GetDecimal(), booking.GetProperty("total").GetDecimal()));
        Assert.Equal("confirmed", booking.GetProperty("status").GetString());
        Assert.False(booking.TryGetProperty("cancelledAt", out _));
    }

    [Fact]
    public async Task Search_finds_a_booking_by_guest_name_email_or_room_title()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var stay = await StayAsync(client);
        var id = await BookAsync(client, stay);

        foreach (var search in new[] { stay.Title.ToLowerInvariant(), stay.GuestEmail.ToUpperInvariant(), stay.GuestName })
        {
            var (data, _) = await AdminRequests.PageAsync(client, $"/api/admin/bookings?search={Uri.EscapeDataString(search)}");
            Assert.Equal([id], data.Ids());
        }
    }

    [Fact]
    public async Task Filters_and_newest_first()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var stay = await StayAsync(client);
        var first = await BookAsync(client, stay);
        var second = await BookAsync(client, stay);

        var (byGuest, _) = await AdminRequests.PageAsync(client, $"/api/admin/bookings?guestId={stay.GuestId}");
        var (pending, _) = await AdminRequests.PageAsync(client, $"/api/admin/bookings?listingId={stay.ListingId}&status=pending");
        var (byIds, _) = await AdminRequests.PageAsync(client, $"/api/admin/bookings?ids={first}");

        Assert.Equal([second, first], byGuest.Ids());
        Assert.Empty(pending.EnumerateArray());
        Assert.Equal([first], byIds.Ids());
    }

    [Fact]
    public async Task Filters_by_check_in_day()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var stay = await StayAsync(client);
        var checkIn = BookingRequests.RandomMonth();
        using (var response = await BookingRequests.BookAsync(client, stay.GuestToken, BookingRequests.Stay(stay.ListingId, checkIn, 2)))
        {
            Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        }

        var (arriving, _) = await AdminRequests.PageAsync(client, $"/api/admin/bookings?listingId={stay.ListingId}&checkIn={checkIn.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)}");
        var (dayAfter, _) = await AdminRequests.PageAsync(client, $"/api/admin/bookings?listingId={stay.ListingId}&checkIn={checkIn.AddDays(1).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)}");

        Assert.Single(arriving.EnumerateArray());
        Assert.Empty(dayAfter.EnumerateArray());
    }

    [Fact]
    public async Task A_cancelled_booking_shows_when()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();
        var stay = await StayAsync(client);
        var id = await BookAsync(client, stay);
        using (var cancel = await HostListingRequests.SendAsync(client, HttpMethod.Post, $"/api/bookings/{id}/cancel", stay.GuestToken))
        {
            Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);
        }

        var (data, _) = await AdminRequests.PageAsync(client, $"/api/admin/bookings?ids={id}");

        var booking = Assert.Single(data.EnumerateArray());
        Assert.Equal("cancelled", booking.GetProperty("status").GetString());
        Assert.True(booking.TryGetProperty("cancelledAt", out _));
    }

    [Fact]
    public async Task An_unknown_status_is_400()
    {
        await using var factory = Factory();
        using var client = factory.CreateClient();

        using var response = await AdminRequests.GetAsync(client, "/api/admin/bookings?status=lost");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
