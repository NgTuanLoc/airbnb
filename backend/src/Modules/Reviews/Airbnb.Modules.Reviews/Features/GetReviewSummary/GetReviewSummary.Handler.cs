using Airbnb.Modules.Reviews.Data;
using Airbnb.SharedKernel;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Hybrid;

namespace Airbnb.Modules.Reviews;

internal static partial class GetReviewSummary
{
    internal sealed class Handler(ReviewsDbContext db, HybridCache cache)
    {
        public ValueTask<ApiResponse<ReviewSummaryDto>> HandleAsync(Query query, CancellationToken cancellationToken) =>
            cache.GetOrCreateAsync(
                $"reviews:summary:{query.SubjectId}",
                async token =>
                {
                    // ponytail: a subject's reviews all in memory (the mentions read their text); SQL aggregates and a
                    // stored mention count if a subject ever has thousands.
                    var reviews = await db.Reviews.AsNoTracking().Where(r => r.SubjectId == query.SubjectId).ToListAsync(token);
                    return ApiResponse.Ok(Summarize(reviews));
                },
                tags: [ReviewsModule.CacheTag],
                cancellationToken: cancellationToken);
    }

    internal static ReviewSummaryDto Summarize(IReadOnlyList<Review> reviews)
    {
        // A stay's review rates all six categories or, in the seeds of other subjects, none.
        var rated = reviews.Where(r => r.Cleanliness is not null).ToList();
        return new ReviewSummaryDto(
            reviews.Count,
            reviews.Count == 0 ? 0 : Round(reviews.Average(r => (decimal)r.Rating)),
            [.. Enumerable.Range(1, 5).Reverse().Select(stars => new StarCount(stars, reviews.Count(r => r.Rating == stars)))],
            rated.Count == 0
                ? null
                : new CategoryAverages(
                    Mean(rated, r => r.Cleanliness), Mean(rated, r => r.Accuracy), Mean(rated, r => r.CheckIn),
                    Mean(rated, r => r.Communication), Mean(rated, r => r.Location), Mean(rated, r => r.Value)),
            ReviewMentions.Count(reviews.Select(r => r.Body)));
    }

    private static decimal Mean(List<Review> rated, Func<Review, int?> category) => Round(rated.Average(r => (decimal)category(r)!.Value));

    // As the listing's own rating: 2 places, half away from zero like Postgres round().
    private static decimal Round(decimal value) => Math.Round(value, 2, MidpointRounding.AwayFromZero);
}
