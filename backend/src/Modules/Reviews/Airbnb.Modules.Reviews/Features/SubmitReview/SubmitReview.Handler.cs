using Airbnb.Modules.Experiences.Contracts;
using Airbnb.Modules.Reviews.Contracts;
using Airbnb.Modules.Reviews.Data;
using Airbnb.Modules.Stays.Contracts;
using Microsoft.Extensions.Caching.Hybrid;
using Airbnb.Messaging;

namespace Airbnb.Modules.Reviews;

internal static partial class SubmitReview
{
    // On images.unsplash.com, which next.config.ts allows; callers can't choose an avatar (spec §3).
    internal const string DefaultAvatar = "https://images.unsplash.com/photo-1557682224-5b8590cd9ec5?w=200&h=200&fit=crop&q=80";

    internal sealed class Handler(
        ReviewsDbContext db,
        IListingLookup listings,
        IExperienceLookup experiences,
        TimeProvider time,
        HybridCache cache)
    {
        // Returns null when the subject doesn't exist.
        public async Task<ReviewDto?> HandleAsync(Command command, CancellationToken cancellationToken)
        {
            var subjectType = command.SubjectType == "stay" ? ReviewSubjectType.Stay : ReviewSubjectType.Experience;
            var exists = subjectType == ReviewSubjectType.Stay
                ? await listings.ExistsAsync(command.SubjectId!, cancellationToken)
                : await experiences.ExistsAsync(command.SubjectId!, cancellationToken);
            if (!exists)
            {
                return null;
            }

            var review = new Review
            {
                Id = Guid.CreateVersion7().ToString(),
                SubjectType = command.SubjectType!,
                SubjectId = command.SubjectId!,
                AuthorName = command.AuthorName!.Trim(),
                AuthorAvatar = DefaultAvatar,
                Rating = command.Rating,
                Body = command.Body!.Trim(),
                CreatedAt = time.GetUtcNow(),
            };

            db.Reviews.Add(review);
            db.Publish(new ReviewSubmitted(review.Id, subjectType, review.SubjectId, review.Rating, review.CreatedAt));
            // One Postgres transaction for the review row and the outgoing event, then the event is relayed.
            await db.SaveChangesAsync(cancellationToken);
            // After the commit, so a concurrent read can't re-cache the list without the new review.
            await cache.RemoveByTagAsync(ReviewsModule.CacheTag, cancellationToken);

            return new ReviewDto(
                review.Id, review.SubjectType, review.SubjectId, review.AuthorName, review.AuthorAvatar, review.Rating, review.Body, review.CreatedAt);
        }
    }
}
