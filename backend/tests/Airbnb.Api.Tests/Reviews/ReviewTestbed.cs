using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Airbnb.Api.Tests.Bookings;
using Airbnb.Api.Tests.Infrastructure;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace Airbnb.Api.Tests.Reviews;

internal sealed record BookedStay(string BookingId, string ListingId, string GuestEmail, string GuestToken, DateOnly CheckIn, DateOnly CheckOut);

// Reviews come only from stays that ended, so these tests book a stay of a fresh host listing (far in the future, like
// every booking test) and move the API's clock past it. Payments answer through FakePaymentService.
internal sealed class ReviewTestbed : IAsyncDisposable
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private readonly WebApplicationFactory<Program> _factory;

    public ReviewTestbed(InfrastructureFixture infrastructure)
    {
        _factory = BookingRequests.Factory(infrastructure).WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(services => services.AddSingleton<TimeProvider>(Clock)));
        Client = _factory.CreateClient();
    }

    public MutableTimeProvider Clock { get; } = new(DateTimeOffset.UtcNow);

    public HttpClient Client { get; }

    // A guest's confirmed three-night stay of a fresh host listing.
    public async Task<BookedStay> BookAsync(string guestName = "Rosa")
    {
        var (hostToken, _, _) = await AuthHelpers.RegisterAsync(Client, "Host");
        var listingId = await BookingRequests.HostListingAsync(Client, hostToken);
        var (guestToken, _, email) = await AuthHelpers.RegisterAsync(Client, guestName);
        var checkIn = BookingRequests.RandomMonth();
        using var response = await BookingRequests.BookAsync(Client, guestToken, BookingRequests.Stay(listingId, checkIn, nights: 3));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return new BookedStay(await IdAsync(response), listingId, email, guestToken, checkIn, checkIn.AddDays(3));
    }

    // The same guest's three nights at the same place from another day (the clock not yet moved: the token still works).
    public async Task<BookedStay> BookAgainAsync(BookedStay stay, DateOnly checkIn)
    {
        using var response = await BookingRequests.BookAsync(Client, stay.GuestToken, BookingRequests.Stay(stay.ListingId, checkIn, nights: 3));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return stay with { BookingId = await IdAsync(response), CheckIn = checkIn, CheckOut = checkIn.AddDays(3) };
    }

    // Moves the clock to midday on the given day and signs the guest in again: a session lasts a week.
    public async Task<string> MoveToAsync(BookedStay stay, DateOnly day)
    {
        Clock.Now = new DateTimeOffset(day.ToDateTime(new TimeOnly(12, 0)), TimeSpan.Zero);
        return await AuthHelpers.LoginAsync(Client, stay.GuestEmail);
    }

    // A stay that ended the day before.
    public async Task<(BookedStay Stay, string Token)> FinishedStayAsync(string guestName = "Rosa")
    {
        var stay = await BookAsync(guestName);
        return (stay, await MoveToAsync(stay, stay.CheckOut.AddDays(1)));
    }

    public async Task<HttpResponseMessage> ReviewAsync(string? token, string json)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/reviews")
        {
            Content = new StringContent(json, Encoding.UTF8, "application/json"),
        };
        if (token is not null)
        {
            request.Authorized(token);
        }

        return await Client.SendAsync(request, Ct);
    }

    public async Task<JsonElement> GetAsync(string path, string? token = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        if (token is not null)
        {
            request.Authorized(token);
        }

        using var response = await Client.SendAsync(request, Ct);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
    }

    // A valid review of the booking: five stars overall, the categories as given.
    public static string Review(
        string bookingId, int rating = 5, string body = "Lovely stay.",
        int cleanliness = 5, int accuracy = 4, int checkIn = 5, int communication = 5, int location = 4, int value = 3) =>
        JsonSerializer.Serialize(new { bookingId, rating, cleanliness, accuracy, checkIn, communication, location, value, body });

    private static async Task<string> IdAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("data").GetProperty("id").GetString()!;

    public async ValueTask DisposeAsync()
    {
        Client.Dispose();
        await _factory.DisposeAsync();
    }
}
