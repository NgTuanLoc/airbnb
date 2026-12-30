using Airbnb.Messaging;
using Airbnb.Modules.Reviews.Contracts;
using Airbnb.Modules.Reviews.Data;
using Airbnb.SharedKernel.Persistence;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Airbnb.Modules.Reviews;

public static class ReviewsModule
{
    internal const string Schema = "reviews";
    internal const string CacheTag = "reviews";

    public static IHostApplicationBuilder AddReviewsModule(this IHostApplicationBuilder builder)
    {
        builder.AddReviewsModuleDatabase();
        // The validation generator only registers request types for AddValidation() calls in this assembly.
        builder.Services.AddValidation();
        builder.Services.AddScoped<ListReviews.Handler>();
        builder.Services.AddScoped<SubmitReview.Handler>();
        builder.Services.AddScoped<GetReviewSummary.Handler>();
        return builder;
    }

    // The module's outbox and ReviewSubmitted on the "review-events" exchange (each rating handler has its own queue).
    // Here because the DbContext is internal.
    public static MessagingBuilder AddReviewsMessaging(this MessagingBuilder messaging) =>
        messaging.AddOutbox<ReviewsDbContext>()
            .PublishToExchange<ReviewSubmitted>("review-submitted", "review-events");

    public static IHostApplicationBuilder AddReviewsModuleDatabase(this IHostApplicationBuilder builder) =>
        builder.AddModuleDbContext<ReviewsDbContext>(Schema, ReviewsDbContext.SeedAsync);

    public static IEndpointRouteBuilder MapReviewsEndpoints(this IEndpointRouteBuilder api)
    {
        ListReviews.Map(api);
        SubmitReview.Map(api);
        GetReviewSummary.Map(api);
        ListMyReviews.Map(api);
        return api;
    }
}
