using System.Security.Claims;
using Airbnb.Modules.Stays.Contracts;
using Airbnb.Modules.Wishlists.Data;
using Airbnb.SharedKernel;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.Modules.Wishlists;

// A guest's own lists of listings: every query is scoped by the caller, so another guest's list reads as missing.
// ponytail: saves load, change and save the list, so two changes to one list at the same moment can lose one; an atomic
// array_append/array_remove if that ever matters.
internal static partial class MyWishlists
{
    internal const int MaxNameLength = 50;
    private const string NotFoundError = "Wishlist not found";

    private static string UserId(ClaimsPrincipal user) => user.FindFirstValue(ClaimTypes.NameIdentifier)!;

    private static NotFound<ApiResponse<object>> ListingNotFound(string listingId) =>
        TypedResults.NotFound(ApiResponse.Fail($"Listing '{listingId}' was not found"));

    internal sealed class Handler(WishlistsDbContext db, IListingLookup listings, TimeProvider time)
    {
        public async Task<Ok<ApiResponse<IReadOnlyList<WishlistDto>>>> ListAsync(ClaimsPrincipal user, CancellationToken cancellationToken)
        {
            var userId = UserId(user);
            IReadOnlyList<WishlistDto> mine = (await db.Wishlists.AsNoTracking()
                    .Where(w => w.UserId == userId)
                    .OrderByDescending(w => w.CreatedAt)
                    .ToListAsync(cancellationToken))
                .ConvertAll(WishlistDto.From);
            return TypedResults.Ok(ApiResponse.Ok(mine));
        }

        public async Task<Results<Ok<ApiResponse<WishlistDto>>, NotFound<ApiResponse<object>>>> GetAsync(
            string id, ClaimsPrincipal user, CancellationToken cancellationToken) =>
            await FindAsync(id, user, cancellationToken) is { } wishlist
                ? TypedResults.Ok(ApiResponse.Ok(WishlistDto.From(wishlist)))
                : TypedResults.NotFound(ApiResponse.Fail(NotFoundError));

        public async Task<Results<Created<ApiResponse<WishlistDto>>, BadRequest<ApiResponse<object>>, NotFound<ApiResponse<object>>>> CreateAsync(
            NewWishlist request, ClaimsPrincipal user, CancellationToken cancellationToken)
        {
            var name = request.Name!.Trim();
            if (name.Length == 0)
            {
                return TypedResults.BadRequest(ApiResponse.Fail("Give your wishlist a name"));
            }
            if (name.Length > MaxNameLength)
            {
                return TypedResults.BadRequest(ApiResponse.Fail($"Wishlist names can be at most {MaxNameLength} characters"));
            }
            if (request.ListingId is { } listingId && !await listings.ExistsAsync(listingId, cancellationToken))
            {
                return ListingNotFound(listingId);
            }

            var wishlist = new Wishlist
            {
                Id = Guid.CreateVersion7().ToString(),
                UserId = UserId(user),
                Name = name,
                CreatedAt = time.GetUtcNow(),
                ListingIds = request.ListingId is { } first ? [first] : [],
            };
            db.Wishlists.Add(wishlist);
            await db.SaveChangesAsync(cancellationToken);
            return TypedResults.Created($"/api/wishlists/{wishlist.Id}", ApiResponse.Ok(WishlistDto.From(wishlist)));
        }

        // Saving a listing twice changes nothing.
        public async Task<Results<Ok<ApiResponse<WishlistDto>>, NotFound<ApiResponse<object>>>> SaveAsync(
            string id, SavedListing request, ClaimsPrincipal user, CancellationToken cancellationToken)
        {
            var listingId = request.ListingId!;
            if (!await listings.ExistsAsync(listingId, cancellationToken))
            {
                return ListingNotFound(listingId);
            }
            if (await FindAsync(id, user, cancellationToken) is not { } wishlist)
            {
                return TypedResults.NotFound(ApiResponse.Fail(NotFoundError));
            }

            if (!wishlist.ListingIds.Contains(listingId))
            {
                wishlist.ListingIds = [.. wishlist.ListingIds, listingId];
                await db.SaveChangesAsync(cancellationToken);
            }
            return TypedResults.Ok(ApiResponse.Ok(WishlistDto.From(wishlist)));
        }

        // Unsaving a listing takes it out of every one of the caller's lists.
        public async Task<NoContent> UnsaveAsync(string listingId, ClaimsPrincipal user, CancellationToken cancellationToken)
        {
            var userId = UserId(user);
            var holding = await db.Wishlists.Where(w => w.UserId == userId && w.ListingIds.Contains(listingId)).ToListAsync(cancellationToken);
            foreach (var wishlist in holding)
            {
                wishlist.ListingIds = [.. wishlist.ListingIds.Where(id => id != listingId)];
            }
            await db.SaveChangesAsync(cancellationToken);
            return TypedResults.NoContent();
        }

        private Task<Wishlist?> FindAsync(string id, ClaimsPrincipal user, CancellationToken cancellationToken)
        {
            var userId = UserId(user);
            return db.Wishlists.SingleOrDefaultAsync(w => w.Id == id && w.UserId == userId, cancellationToken);
        }
    }
}
