using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Airbnb.Api.Tests.Infrastructure;
using static Airbnb.Api.Tests.Bookings.BookingRequests;

namespace Airbnb.Api.Tests.Bookings;

// What Bookings records for the audit trail: a guest's request, how the payment settled it, and a cancellation. With the
// pending-booking tests, so no reconciler settles these first.
[Collection(PendingBookings.Collection)]
public sealed class BookingAuditTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static async Task<HttpResponseMessage> CancelAsync(HttpClient client, string token, string bookingId)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/bookings/{bookingId}/cancel").Authorized(token);
        return await client.SendAsync(request, Ct);
    }

    private static async Task<JsonElement> BookingAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("data");

    // A failed request answers without the booking's id: it's the one the guest asked for.
    private static async Task<string> RequestedByAsync(AuditListener requests, string guestId) =>
        Assert.Single(await requests.WhereAsync(e => e.Action == "booking.requested" && e.ActorId == guestId, 1)).SubjectId;

    [Fact]
    public async Task A_booking_its_confirmation_and_its_cancellation_are_recorded()
    {
        await using var factory = Factory(infrastructure);
        using var client = factory.CreateClient();
        await using var audit = await AuditListener.StartAsync(infrastructure);
        var host = await AuthHelpers.RegisterAsync(client);
        var guest = await AuthHelpers.RegisterAsync(client);
        var listingId = await HostListingAsync(client, host.Token);
        var checkIn = RandomMonth();

        using var booked = await BookAsync(client, guest.Token, Stay(listingId, checkIn, 3));
        Assert.Equal(HttpStatusCode.Created, booked.StatusCode);
        var booking = await BookingAsync(booked);
        var id = booking.GetProperty("id").GetString()!;
        using var cancelled = await CancelAsync(client, guest.Token, id);
        Assert.Equal(HttpStatusCode.OK, cancelled.StatusCode);

        var events = await audit.ForAsync(id, 3);
        Assert.Equal(["booking.requested", "booking.confirmed", "booking.cancelled"], events.Select(e => e.Action));
        Assert.Equal(new Dictionary<string, string>
        {
            ["listingId"] = listingId,
            ["checkIn"] = checkIn.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            ["checkOut"] = checkIn.AddDays(3).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            ["guests"] = "2",
            ["total"] = booking.GetProperty("priceBreakdown").GetProperty("total").GetDecimal().ToString("0.00", CultureInfo.InvariantCulture),
        }, events[0].Details);
        Assert.Equal(new Dictionary<string, string> { ["from"] = "confirmed" }, events[2].Details);
        Assert.Equal([guest.UserId, null, guest.UserId], events.Select(e => e.ActorId));
    }

    [Fact]
    public async Task A_cancelled_pending_booking_is_recorded_as_cancelled_from_pending()
    {
        await using var factory = Factory(infrastructure);
        using var client = factory.CreateClient();
        await using var audit = await AuditListener.StartAsync(infrastructure);
        var host = await AuthHelpers.RegisterAsync(client);
        var guest = await AuthHelpers.RegisterAsync(client);
        var listingId = await HostListingAsync(client, host.Token);

        using var booked = await BookAsync(client, guest.Token, Stay(listingId, RandomMonth(), 2, card: FakePaymentService.Processing));
        Assert.Equal(HttpStatusCode.Accepted, booked.StatusCode);
        var id = (await BookingAsync(booked)).GetProperty("id").GetString()!;
        using var cancelled = await CancelAsync(client, guest.Token, id);
        Assert.Equal(HttpStatusCode.OK, cancelled.StatusCode);

        Assert.Equal("booking.cancelled from=pending", AuditListener.Describe(await audit.ForAsync(id, 2))[^1]);
    }

    [Theory]
    [InlineData(FakePaymentService.Declined, HttpStatusCode.PaymentRequired, "booking.declined")]
    [InlineData(FakePaymentService.Invalid, HttpStatusCode.BadRequest, "booking.released reason=invalid_card")]
    public async Task A_booking_the_payment_refuses_is_recorded(string card, HttpStatusCode answer, string recorded)
    {
        await using var factory = Factory(infrastructure);
        using var client = factory.CreateClient();
        await using var requests = await AuditListener.StartAsync(infrastructure);
        await using var audit = await AuditListener.StartAsync(infrastructure);
        var host = await AuthHelpers.RegisterAsync(client);
        var guest = await AuthHelpers.RegisterAsync(client);
        var listingId = await HostListingAsync(client, host.Token);

        using var booked = await BookAsync(client, guest.Token, Stay(listingId, RandomMonth(), 2, card: card));
        Assert.Equal(answer, booked.StatusCode);

        var events = await audit.ForAsync(await RequestedByAsync(requests, guest.UserId), 2);
        Assert.Equal(["booking.requested", recorded.Split(' ')[0]], events.Select(e => e.Action));
        Assert.Equal(recorded, AuditListener.Describe(events)[1]);
        Assert.Null(events[1].ActorId);
    }
}
