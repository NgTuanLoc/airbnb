using System.Security.Claims;
using Airbnb.Messaging;
using Airbnb.Modules.Bookings.Contracts;
using Airbnb.Modules.Reviews.Contracts;
using Airbnb.Modules.Reviews.Data;
using Airbnb.SharedKernel;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Hybrid;
using Npgsql;

namespace Airbnb.Modules.Reviews;

internal static partial class SubmitReview
{
    // On images.unsplash.com, which next.config.ts allows; callers can't choose an avatar (spec §3).
    internal const string DefaultAvatar = "https://images.unsplash.com/photo-1557682224-5b8590cd9ec5?w=200&h=200&fit=crop&q=80";

    // As on Airbnb: a stay can be reviewed from its checkout day until 14 days after.
    internal const int ReviewWindowDays = 14;

    internal sealed class Handler(ReviewsDbContext db, IStayHistory stays, TimeProvider time, HybridCache cache)
    {
        public async Task<Results<Created<ApiResponse<ReviewDto>>, NotFound<ApiResponse<object>>, Conflict<ApiResponse<object>>>> HandleAsync(
            Command command, ClaimsPrincipal user, CancellationToken cancellationToken)
        {
            var guestId = user.FindFirstValue(ClaimTypes.NameIdentifier)!;
            // Someone else's booking is as unknown as a made-up one: its id says nothing about who stayed where.
            if (await stays.FindAsync(command.BookingId!, guestId, cancellationToken) is not { } stay)
            {
                return TypedResults.NotFound(ApiResponse.Fail("Booking not found"));
            }

            var today = DateOnly.FromDateTime(time.GetUtcNow().UtcDateTime);
            if (Refusal(stay, today) is { } refusal)
            {
                return TypedResults.Conflict(refusal);
            }

            var review = new Review
            {
                Id = Guid.CreateVersion7().ToString(),
                SubjectType = "stay",
                SubjectId = stay.ListingId,
                BookingId = command.BookingId,
                AuthorId = guestId,
                AuthorName = user.FindFirstValue(ClaimTypes.Name)!,
                AuthorAvatar = DefaultAvatar,
                Rating = command.Rating,
                Cleanliness = command.Cleanliness,
                Accuracy = command.Accuracy,
                CheckIn = command.CheckIn,
                Communication = command.Communication,
                Location = command.Location,
                Value = command.Value,
                Body = command.Body!.Trim(),
                CreatedAt = time.GetUtcNow(),
            };

            db.Reviews.Add(review);
            db.Publish(new ReviewSubmitted(review.Id, ReviewSubjectType.Stay, review.SubjectId, review.Rating, review.CreatedAt));
            try
            {
                // One Postgres transaction for the review row and the outgoing event, then the event is relayed.
                await db.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateException exception) when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                // The unique index on BookingId: this stay has its review.
                return TypedResults.Conflict(ApiResponse.Fail("You've already reviewed this stay.", "already_reviewed"));
            }

            // After the commit, so a concurrent read can't re-cache the list without the new review.
            await cache.RemoveByTagAsync(ReviewsModule.CacheTag, cancellationToken);
            return TypedResults.Created((string?)null, ApiResponse.Ok(new ReviewDto(
                review.Id, review.SubjectType, review.SubjectId, review.AuthorName, review.AuthorAvatar, review.Rating, review.Body, review.CreatedAt)));
        }

        private static ApiResponse<object>? Refusal(GuestStay stay, DateOnly today) => stay switch
        {
            { IsConfirmed: false } => ApiResponse.Fail("Only a confirmed stay can be reviewed.", "not_reviewable"),
            _ when today < stay.CheckOut => ApiResponse.Fail("You can review this stay once it ends.", "stay_not_finished"),
            _ when today > stay.CheckOut.AddDays(ReviewWindowDays) =>
                ApiResponse.Fail($"Reviews close {ReviewWindowDays} days after checkout.", "review_window_closed"),
            _ => null,
        };
    }
}
