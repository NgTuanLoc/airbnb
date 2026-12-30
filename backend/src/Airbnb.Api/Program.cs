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
using Airbnb.Modules.Wishlists;
using Airbnb.SharedKernel;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.Caching.Hybrid;
using Npgsql;
using Scalar.AspNetCore;
using System.Text.Json.Serialization;

var builder = WebApplication.CreateBuilder(args);

// Registered before AddServiceDefaults so it is chosen ahead of the default ProblemDetails JSON writer.
builder.Services.AddSingleton<IProblemDetailsWriter, EnvelopeProblemDetailsWriter>();
builder.AddServiceDefaults();
builder.Services.AddSingleton(TimeProvider.System);
builder.AddNpgsqlDataSource("airbnb");

// HybridCache: 1-minute in-memory layer over a 10-minute Redis layer guarded by Polly (spec §2, §4).
// No health check: the API serves without its cache (the resilient cache falls back to the database), so Redis being
// down mustn't make it unready. The same holds for Kafka, blob storage and the broker (their modules turn theirs off).
builder.AddRedisDistributedCache("redis", settings => settings.DisableHealthChecks = true);
builder.Services.AddResilientDistributedCache();
builder.Services.AddHybridCache(options => options.DefaultEntryOptions = new HybridCacheEntryOptions
{
    Expiration = TimeSpan.FromMinutes(10),
    LocalCacheExpiration = TimeSpan.FromMinutes(1),
});

builder.Services.AddApiRateLimiting(builder.Configuration);
// The OpenAPI document is the frontend's contract (its zod schemas are generated from it: ApiContractTests), so it says
// what goes over the wire: numbers are only numbers (the web default also reads them from strings, which the document
// then allows), and a property left out when null isn't required.
builder.Services.ConfigureHttpJsonOptions(options => options.SerializerOptions.NumberHandling = JsonNumberHandling.Strict);
// Two documents: v1, the site's (frontend/lib/api-client/openapi.json), and admin, the operator console's reads
// (admin/web/src/api/api.openapi.json). The default ShouldInclude also takes endpoints without a group name.
const string AdminDocument = "admin";
builder.Services.AddOpenApi("v1", ConfigureOpenApi);
builder.Services.AddOpenApi(AdminDocument, options =>
{
    ConfigureOpenApi(options);
    options.ShouldInclude = description => description.GroupName == AdminDocument;
});

static void ConfigureOpenApi(OpenApiOptions options)
{
    // Every slice calls its request body Command, so each schema takes its slice's name (SubmitReviewCommand); under one
    // shared "Command" schema, one body described them all.
    options.CreateSchemaReferenceId = type => type.Type is { IsNested: true, Name: "Command" }
        ? type.Type.DeclaringType!.Name + type.Type.Name
        : OpenApiOptions.CreateDefaultSchemaReferenceId(type);
    options.AddSchemaTransformer((schema, context, _) =>
    {
        var omittedWhenNull = context.JsonTypeInfo.Properties.Where(property =>
            property.AttributeProvider?.GetCustomAttributes(typeof(JsonIgnoreAttribute), inherit: false)
                is [JsonIgnoreAttribute { Condition: JsonIgnoreCondition.WhenWritingNull }]);
        foreach (var property in omittedWhenNull)
        {
            schema.Required?.Remove(property.Name);
        }
        return Task.CompletedTask;
    });
}

builder.AddStaysModule();
builder.AddHostsModule();
builder.AddExperiencesModule();
builder.AddServicesModule();
builder.AddReviewsModule();
builder.AddIdentityModule();
builder.AddBookingsModule();
builder.AddMediaModule();
builder.AddInsightsModule();
builder.AddWishlistsModule();

// Messaging (Airbnb.Messaging over the "messaging" AMQP connection: LavinMQ or RabbitMQ, chosen in the AppHost). A
// review, or a booking change, and its event commit in one Postgres transaction (each module's outbox); a relay then
// sends the event to the broker. Each handler reads its own durable queue with its own retries, so one failing never
// blocks or re-runs another. The payment service announces each payment's outcome on its "payment-events" exchange;
// Bookings settles from it. Transient database errors get three retries (100 ms, 500 ms, 2 s), anything else goes
// straight to the queue's error queue (spec §3).
var transientDatabaseErrors = new RetryPolicy(
    [TimeSpan.FromMilliseconds(100), TimeSpan.FromMilliseconds(500), TimeSpan.FromSeconds(2)],
    exception => exception is NpgsqlException { IsTransient: true });
builder.AddMessaging()
    .PublishAuditEvents()
    .AddReviewsMessaging()
    .AddBookingsMessaging()
    .AddIdentityMessaging()
    .AddStaysMessaging()
    .Consume<ReviewSubmitted, StaysReviewSubmittedHandler>("review-submitted", "stays.review-submitted", bindTo: "review-events", transientDatabaseErrors)
    .Consume<ReviewSubmitted, ExperiencesReviewSubmittedHandler>("review-submitted", "experiences.review-submitted", bindTo: "review-events", transientDatabaseErrors)
    .Consume<PaymentSucceeded, PaymentSucceededHandler>("payment-succeeded", "bookings.payments", bindTo: "payment-events", transientDatabaseErrors)
    .Consume<PaymentDeclined, PaymentDeclinedHandler>("payment-declined", "bookings.payments", bindTo: "payment-events", transientDatabaseErrors);

// The browser's IP arrives as X-Forwarded-For from the Next.js server; the defaults trust only loopback proxies,
// which is where Aspire runs Next. Behind other proxies, add them to KnownProxies/KnownNetworks.
builder.Services.Configure<ForwardedHeadersOptions>(options => options.ForwardedHeaders = ForwardedHeaders.XForwardedFor);

var app = builder.Build();

app.UseForwardedHeaders();

app.UseDefaultExceptionHandler();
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
api.MapWishlistsEndpoints();

// The operator console's reads (admin/): GETs behind X-Admin-Key, in the admin document only.
var admin = api.MapGroup("/admin").WithGroupName(AdminDocument).RequireAdminKey();
admin.MapStaysAdminEndpoints();
admin.MapBookingsAdminEndpoints();
admin.MapIdentityAdminEndpoints();

await app.RunAsync();
