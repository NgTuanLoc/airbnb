using System.Security.Claims;
using Airbnb.Modules.Reviews.Data;
using Airbnb.SharedKernel;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.Modules.Reviews;

internal static partial class ListMyReviews
{
    // The caller's reviews, newest first, with the stays they review: the trips pages show what's reviewed.
    internal sealed record MyReviewDto(string Id, string BookingId, string SubjectId, int Rating, string Body, DateTimeOffset CreatedAt);

    internal static void Map(IEndpointRouteBuilder api) =>
        api.MapGet("/reviews/mine", async (ClaimsPrincipal user, ReviewsDbContext db, CancellationToken cancellationToken) =>
        {
            var authorId = user.FindFirstValue(ClaimTypes.NameIdentifier)!;
            var reviews = await db.Reviews.AsNoTracking()
                .Where(r => r.AuthorId == authorId)
                .OrderByDescending(r => r.CreatedAt)
                .Select(r => new MyReviewDto(r.Id, r.BookingId!, r.SubjectId, r.Rating, r.Body, r.CreatedAt))
                .ToListAsync(cancellationToken);
            return TypedResults.Ok(ApiResponse.Ok(reviews));
        }).RequireAuthorization();
}
