using System.Net;
using Airbnb.Api.Tests.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Polly.CircuitBreaker;
using static Airbnb.Api.Tests.Bookings.BookingRequests;

namespace Airbnb.Api.Tests.Bookings;

// The resilience handler around the payment service gives up with exceptions of its own (a timeout, an open circuit),
// which aren't HttpRequestExceptions: they count as no answer too.
[Collection(PendingBookings.Collection)]
public sealed class PaymentOutageTests(InfrastructureFixture infrastructure)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private sealed class Broken(HttpMessageHandler inner, Func<HttpRequestMessage, bool> when) : DelegatingHandler(inner)
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            when(request) ? throw new BrokenCircuitException() : base.SendAsync(request, cancellationToken);
    }

    private WebApplicationFactory<Program> With(
        FakePaymentService service, Func<HttpRequestMessage, bool> broken, Action<IWebHostBuilder>? configure = null) =>
        Factory(infrastructure, payments: service).WithWebHostBuilder(builder =>
        {
            configure?.Invoke(builder);
            builder.ConfigureTestServices(services =>
                services.AddHttpClient("payments").ConfigurePrimaryHttpMessageHandler(() => new Broken(service, broken)));
        });

    private static async Task<string> PendingAsync(HttpClient client, string token)
    {
        using var booked = await BookAsync(client, token, Stay("l14", RandomMonth(), 2, card: FakePaymentService.Processing));
        Assert.Equal(HttpStatusCode.Accepted, booked.StatusCode);
        return await PaymentFlowTests.IdAsync(booked);
    }

    [Fact]
    public async Task Booking_stays_pending_when_the_circuit_is_open()
    {
        await using var factory = With(new FakePaymentService(), request => request.Method == HttpMethod.Post);
        using var client = factory.CreateClient();
        var token = (await AuthHelpers.RegisterAsync(client)).Token;

        using var booked = await BookAsync(client, token, Stay("l14", RandomMonth(), 2));

        Assert.Equal(HttpStatusCode.Accepted, booked.StatusCode);
    }

    [Fact]
    public async Task Cancelling_answers_503_when_the_void_gets_no_answer()
    {
        await using var factory = With(new FakePaymentService(), request => request.RequestUri!.AbsolutePath.EndsWith("/void", StringComparison.Ordinal));
        using var client = factory.CreateClient();
        var token = (await AuthHelpers.RegisterAsync(client)).Token;
        var id = await PendingAsync(client, token);

        using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/bookings/{id}/cancel").Authorized(token);
        using var cancelled = await client.SendAsync(request, Ct);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, cancelled.StatusCode);
    }

    [Fact]
    public async Task One_unanswered_status_is_logged_and_holds_up_no_other_booking()
    {
        using var logs = new LogCapture();
        var service = new FakePaymentService();
        string? stuck = null;
        await using var factory = With(
            service,
            request => stuck is not null && request.Method == HttpMethod.Get && request.RequestUri!.AbsolutePath.EndsWith(stuck, StringComparison.Ordinal),
            builder => builder.UseSetting("Bookings:Payments:ReconcilerEnabled", "true")
                .UseSetting("Bookings:Payments:ReconcileInterval", "00:00:00.5")
                .ConfigureLogging(logging => logging.AddProvider(logs)));
        using var client = factory.CreateClient();
        var token = (await AuthHelpers.RegisterAsync(client)).Token;
        stuck = await PendingAsync(client, token);
        var other = await PendingAsync(client, token);
        service.Settle(other, "succeeded");

        Assert.Equal("confirmed", await PaymentFlowTests.WaitForStatusAsync(client, token, other, "confirmed"));
        Assert.Contains(logs.Entries, e => e.Level == LogLevel.Warning && e.Message.Contains(stuck, StringComparison.Ordinal));
    }
}
