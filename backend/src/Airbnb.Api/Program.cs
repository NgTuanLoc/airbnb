using Airbnb.Api.Caching;
using Airbnb.Api.Messaging;
using Airbnb.Api.Errors;
using Airbnb.Api.RateLimiting;
using Airbnb.Messaging;
using Airbnb.Modules.Bookings;
using Airbnb.Modules.Experiences;
using Airbnb.Modules.Hosts;
using Airbnb.Modules.Identity;
using Airbnb.Modules.Insights;
using Airbnb.Modules.Media;
using Airbnb.Modules.Reviews;
using Airbnb.Modules.Reviews.Contracts;
using Airbnb.Modules.Services;
using Airbnb.Modules.Stays;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.Caching.Hybrid;
using Npgsql;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();
builder.Services.AddSingleton(TimeProvider.System);
builder.AddNpgsqlDataSource("airbnb");

// HybridCache: 1-minute in-memory layer over a 10-minute Redis layer guarded by Polly (spec §2, §4).
builder.AddRedisDistributedCache("redis");
builder.Services.AddResilientDistributedCache();
builder.Services.AddHybridCache(options => options.DefaultEntryOptions = new HybridCacheEntryOptions
{
    Expiration = TimeSpan.FromMinutes(10),
    LocalCacheExpiration = TimeSpan.FromMinutes(1),
});

// Registered before AddProblemDetails so it is chosen ahead of the default ProblemDetails JSON writer.
builder.Services.AddSingleton<IProblemDetailsWriter, EnvelopeProblemDetailsWriter>();
builder.Services.AddProblemDetails();
builder.Services.AddApiRateLimiting(builder.Configuration);
builder.Services.AddOpenApi();

builder.AddStaysModule();
builder.AddHostsModule();
builder.AddExperiencesModule();
builder.AddServicesModule();
builder.AddReviewsModule();
builder.AddIdentityModule();
builder.AddBookingsModule();
builder.AddMediaModule();
builder.AddInsightsModule();

// Messaging (Airbnb.Messaging over the "messaging" AMQP connection: LavinMQ or RabbitMQ, chosen in the AppHost). A
// review, or a booking change, and its event commit in one Postgres transaction (each module's outbox); a relay then
// sends the event to the broker. Each handler reads its own durable queue with its own retries, so one failing never
// blocks or re-runs another. The payment service announces each payment's outcome on its "payments" exchange;
// Bookings settles from it. Transient database errors get three retries (100 ms, 500 ms, 2 s), anything else goes
// straight to the queue's error queue (spec §3).
var transientDatabaseErrors = new RetryPolicy(
    [TimeSpan.FromMilliseconds(100), TimeSpan.FromMilliseconds(500), TimeSpan.FromSeconds(2)],
    exception => exception is NpgsqlException { IsTransient: true });
builder.AddMessaging()
    .AddReviewsMessaging()
    .AddBookingsMessaging()
    .Consume<ReviewSubmitted, StaysReviewSubmittedHandler>("review-submitted", "stays.review-submitted", bindTo: "reviews", transientDatabaseErrors)
    .Consume<ReviewSubmitted, ExperiencesReviewSubmittedHandler>("review-submitted", "experiences.review-submitted", bindTo: "reviews", transientDatabaseErrors)
    .Consume<PaymentSucceeded, PaymentSucceededHandler>("payment-succeeded", "bookings.payments", bindTo: "payments", transientDatabaseErrors)
    .Consume<PaymentDeclined, PaymentDeclinedHandler>("payment-declined", "bookings.payments", bindTo: "payments", transientDatabaseErrors);

// The browser's IP arrives as X-Forwarded-For from the Next.js server; the defaults trust only loopback proxies,
// which is where Aspire runs Next. Behind other proxies, add them to KnownProxies/KnownNetworks.
builder.Services.Configure<ForwardedHeadersOptions>(options => options.ForwardedHeaders = ForwardedHeaders.XForwardedFor);

var app = builder.Build();

app.UseForwardedHeaders();

// A malformed request (an unparsable JSON body, "?page=abc") is the client's fault: keep its 400 instead of the default 500.
app.UseExceptionHandler(new ExceptionHandlerOptions
{
    StatusCodeSelector = exception => exception is BadHttpRequestException badRequest
        ? badRequest.StatusCode
        : StatusCodes.Status500InternalServerError,
});
app.UseStatusCodePages();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

app.MapDefaultEndpoints();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

var api = app.MapGroup("/api");
api.MapStaysEndpoints();
api.MapHostsEndpoints();
api.MapExperiencesEndpoints();
api.MapServicesEndpoints();
api.MapReviewsEndpoints();
api.MapIdentityEndpoints();
api.MapBookingsEndpoints();
api.MapMediaEndpoints();
api.MapInsightsEndpoints();

await app.RunAsync();
