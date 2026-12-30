using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Airbnb.Api.Tests.Infrastructure;
using static Airbnb.Api.Tests.Bookings.BookingRequests;

namespace Airbnb.Api.Tests.Bookings;

// The public quote (the reservation card's and the assistant's): what booking the stay would cost, by the booking rules,
// and whether its nights are free.
public sealed class ListingQuoteTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static string Day(DateOnly date) => date.ToString("yyyy-MM-dd");

    private static Task<HttpResponseMessage> QuoteAsync(HttpClient client, string listingId, DateOnly checkIn, int nights, int guests = 2) =>
        client.GetAsync($"/api/listings/{listingId}/quote?checkIn={Day(checkIn)}&checkOut={Day(checkIn.AddDays(nights))}&guests={guests}", Ct);

    private static async Task<JsonElement> DataAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("data");
    }

    [Fact]
    public async Task A_quote_prices_the_stay_as_booking_would_and_sees_booked_nights()
    {
        await using var factory = Factory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client);
        var guest = await AuthHelpers.RegisterAsync(client);
        var listingId = await HostListingAsync(client, host.Token, pricePerNight: 100);
        var month = RandomMonth();
        using var booked = await BookAsync(client, guest.Token, Stay(listingId, month.AddDays(3), 2));
        Assert.Equal(HttpStatusCode.Created, booked.StatusCode);

        // Leaves the day the booking starts: a check-out day can be the next guest's check-in day.
        using var free = await QuoteAsync(client, listingId, month, 3);
        using var taken = await QuoteAsync(client, listingId, month.AddDays(4), 2);
        using var catalog = await QuoteAsync(client, "l16", month, 1, guests: 1);

        var quote = await DataAsync(free);
        Assert.Equal(listingId, quote.GetProperty("listingId").GetString());
        Assert.Equal("Sunny loft by the river", quote.GetProperty("title").GetString());
        Assert.Equal(Day(month), quote.GetProperty("checkIn").GetString());
        Assert.Equal(Day(month.AddDays(3)), quote.GetProperty("checkOut").GetString());
        Assert.Equal(3, quote.GetProperty("nights").GetInt32());
        Assert.True(quote.GetProperty("available").GetBoolean());
        var breakdown = quote.GetProperty("priceBreakdown");
        Assert.Equal(
            [("$100 x 3 nights", 300m), ("Cleaning fee", 75m), ("Airbnb service fee", 42m)],
            breakdown.GetProperty("lineItems").EnumerateArray().Select(item => (item.GetProperty("label").GetString(), item.GetProperty("amount").GetDecimal())));
        Assert.Equal(417m, breakdown.GetProperty("total").GetDecimal());
        Assert.False((await DataAsync(taken)).GetProperty("available").GetBoolean());
        Assert.Equal(1, (await DataAsync(catalog)).GetProperty("nights").GetInt32());
    }

    [Fact]
    public async Task A_quote_refuses_what_booking_would()
    {
        await using var factory = Factory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client);
        var small = await HostListingAsync(client, host.Token, maxGuests: 2, minNights: 2);
        var unlisted = await HostListingAsync(client, host.Token);
        using var unlist = await HostListingRequests.SendAsync(client, HttpMethod.Patch, $"/api/host/listings/{unlisted}/status", host.Token, new { status = "unlisted" });
        Assert.Equal(HttpStatusCode.OK, unlist.StatusCode);
        var month = RandomMonth();

        using var tooMany = await QuoteAsync(client, small, month, 2, guests: 3);
        using var noGuests = await QuoteAsync(client, small, month, 2, guests: 0);
        using var notTaking = await QuoteAsync(client, unlisted, month, 2);
        using var unknown = await QuoteAsync(client, "l999", month, 2);
        using var past = await client.GetAsync($"/api/listings/{small}/quote?checkIn=2000-01-01&checkOut=2000-01-03&guests=2", Ct);
        using var tooLong = await QuoteAsync(client, small, month, 31);
        using var tooShort = await QuoteAsync(client, small, month, 1);

        Assert.Equal((HttpStatusCode.BadRequest, "This place allows at most 2 guests"), (tooMany.StatusCode, await ErrorAsync(tooMany)));
        Assert.Equal((HttpStatusCode.BadRequest, "At least 1 guest is required"), (noGuests.StatusCode, await ErrorAsync(noGuests)));
        Assert.Equal((HttpStatusCode.BadRequest, "This place isn't taking bookings right now"), (notTaking.StatusCode, await ErrorAsync(notTaking)));
        Assert.Equal((HttpStatusCode.NotFound, "Listing 'l999' was not found"), (unknown.StatusCode, await ErrorAsync(unknown)));
        Assert.Equal((HttpStatusCode.BadRequest, "Check-in can't be in the past"), (past.StatusCode, await ErrorAsync(past)));
        Assert.Equal((HttpStatusCode.BadRequest, "Stays can be at most 30 nights"), (tooLong.StatusCode, await ErrorAsync(tooLong)));
        Assert.Equal((HttpStatusCode.BadRequest, "This place has a 2-night minimum"), (tooShort.StatusCode, await ErrorAsync(tooShort)));
    }

    [Fact]
    public async Task A_week_or_a_month_gets_the_listings_discount()
    {
        await using var factory = Factory(infrastructure);
        using var client = factory.CreateClient();
        var host = await AuthHelpers.RegisterAsync(client);
        var listingId = await HostListingAsync(client, host.Token, pricePerNight: 100, weeklyDiscount: 10, monthlyDiscount: 20);
        var month = RandomMonth();

        using var week = await QuoteAsync(client, listingId, month, 7);
        using var monthLong = await QuoteAsync(client, listingId, month, 28);

        var weekly = (await DataAsync(week)).GetProperty("priceBreakdown");
        Assert.Equal(
            [("$100 x 7 nights", 700m), ("Weekly stay discount", -70m), ("Cleaning fee", 75m), ("Airbnb service fee", 88m)],
            LineItems(weekly));
        Assert.Equal(793m, weekly.GetProperty("total").GetDecimal());
        var monthly = (await DataAsync(monthLong)).GetProperty("priceBreakdown");
        Assert.Equal(("Monthly stay discount", -560m), LineItems(monthly).ElementAt(1));
        Assert.Equal(2629m, monthly.GetProperty("total").GetDecimal());
    }
}
