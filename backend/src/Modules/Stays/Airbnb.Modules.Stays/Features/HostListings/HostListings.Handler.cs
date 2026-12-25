using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.Json;
using Airbnb.Messaging;
using Airbnb.Modules.Hosts.Contracts;
using Airbnb.Modules.Stays.Data;
using Airbnb.SharedKernel;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Hybrid;

namespace Airbnb.Modules.Stays.Listings;

internal static partial class HostListings
{
    internal const string IdPrefix = "hl-";
    private const string NotFoundError = "Listing not found";
    // After the seed listings in the search, oldest first: the ids are version-7 GUIDs, which sort by creation.
    private const int HostListingSortOrder = int.MaxValue;
    private const int MaxOffsetSteps = 2000; // ±0.02° in 0.00001° steps

    private static readonly Func<Listing, ListingDto> ToDto = ListingDto.Projection.Compile();

    private static readonly (Func<Input, bool> IsMet, string Error)[] Rules =
    [
        (input => input.Title!.Trim().Length is >= 5 and <= 80, "Titles need 5–80 characters"),
        (input => input.Description!.Trim().Length is >= 20 and <= 1000, "Descriptions need 20–1000 characters"),
        (input => HostListingOptions.PropertyTypes.Contains(input.PropertyType), "Pick a property type"),
        (input => HostListingOptions.Categories.Contains(input.Category), "Pick a category"),
        (input => HostListingOptions.City(input.CityId!) is not null, "Pick a city"),
        (input => input.Baths % 0.5m == 0, "Baths go in steps of 0.5"),
        (input => input.Amenities!.All(HostListingOptions.Amenities.Contains), "Unknown amenity"),
        (input => input.Amenities!.Distinct().Count() == input.Amenities!.Count, "Amenities must be unique"),
        (input => input.Photos!.Count is >= 1 and <= HostListingOptions.MaxPhotos
            && input.Photos.All(HostListingOptions.IsPhoto) && input.Photos.Distinct().Count() == input.Photos.Count, "Pick 1 to 5 photos"),
    ];

    internal static string? Problem(Input input) => Array.Find(Rules, rule => !rule.IsMet(input)).Error;

    private static string HostId(ClaimsPrincipal user) => user.FindFirstValue(ClaimTypes.NameIdentifier)!;

    // The city's center moved by up to ±0.02°, so host listings in one city don't share a map pin.
    private static Location Pin(HostListingOptions.HostCity city) => new()
    {
        City = city.Name,
        Country = city.Country,
        Lat = city.Lat + RandomNumberGenerator.GetInt32(-MaxOffsetSteps, MaxOffsetSteps + 1) / 100_000d,
        Lng = city.Lng + RandomNumberGenerator.GetInt32(-MaxOffsetSteps, MaxOffsetSteps + 1) / 100_000d,
    };

    // What the host's input says about the listing; the pin moves only with the city.
    private static void Apply(Listing listing, Input input)
    {
        var city = HostListingOptions.City(input.CityId!)!;
        if (listing.CityId != city.Id)
        {
            listing.CityId = city.Id;
            listing.Location = Pin(city);
        }
        listing.Title = input.Title!.Trim();
        listing.Description = input.Description!.Trim();
        listing.PropertyType = input.PropertyType!;
        listing.Category = input.Category!;
        listing.MaxGuests = input.MaxGuests;
        listing.Bedrooms = input.Bedrooms;
        listing.Beds = input.Beds;
        listing.Baths = input.Baths;
        listing.Amenities = [.. input.Amenities!];
        listing.Photos = [.. input.Photos!];
        listing.PricePerNight = input.PricePerNight;
    }

    internal sealed class Handler(StaysDbContext db, HybridCache cache, IHostProfiles hostProfiles)
    {
        public async Task<Ok<ApiResponse<IReadOnlyList<ListingDto>>>> ListMineAsync(ClaimsPrincipal user, CancellationToken cancellationToken)
        {
            var hostId = HostId(user);
            IReadOnlyList<ListingDto> listings = await db.Listings.AsNoTracking()
                .Where(l => l.HostId == hostId)
                .OrderByDescending(l => l.Id)
                .Select(ListingDto.Projection)
                .ToListAsync(cancellationToken);
            return TypedResults.Ok(ApiResponse.Ok(listings));
        }

        public async Task<Results<Created<ApiResponse<ListingDto>>, BadRequest<ApiResponse<object>>>> CreateAsync(
            Input input, ClaimsPrincipal user, CancellationToken cancellationToken)
        {
            if (Problem(input) is { } problem)
            {
                return TypedResults.BadRequest(ApiResponse.Fail(problem));
            }

            var hostId = HostId(user);
            // Before the listing, so its page never lacks a host.
            await hostProfiles.EnsureAsync(hostId, user.FindFirstValue(ClaimTypes.Name)!, cancellationToken);
            // Apply fills in the rest from the input.
            var listing = new Listing
            {
                Id = IdPrefix + Guid.CreateVersion7(),
                HostId = hostId,
                SortOrder = HostListingSortOrder,
                Title = "",
                Description = "",
                PropertyType = "",
                Category = "",
                Location = null!,
                Photos = [],
                Amenities = [],
            };
            Apply(listing, input);
            db.Listings.Add(listing);
            db.Audit("listing.created", hostId, "listing", listing.Id, new Dictionary<string, string> { ["title"] = listing.Title });
            await SaveAsync(cancellationToken);
            return TypedResults.Created($"/api/listings/{listing.Id}", ApiResponse.Ok(ToDto(listing)));
        }

        public async Task<Results<Ok<ApiResponse<ListingDto>>, BadRequest<ApiResponse<object>>, NotFound<ApiResponse<object>>>> UpdateAsync(
            string id, Input input, ClaimsPrincipal user, CancellationToken cancellationToken)
        {
            if (Problem(input) is { } problem)
            {
                return TypedResults.BadRequest(ApiResponse.Fail(problem));
            }
            if (await FindOwnedAsync(id, user, cancellationToken) is not { } listing)
            {
                return TypedResults.NotFound(ApiResponse.Fail(NotFoundError));
            }

            Apply(listing, input);
            // What the host changed, by name; an update that changes nothing records nothing.
            db.ChangeTracker.DetectChanges();
            var changed = db.Entry(listing).Properties.Where(p => p.IsModified)
                .Select(p => JsonNamingPolicy.CamelCase.ConvertName(p.Metadata.Name)).Order(StringComparer.Ordinal).ToList();
            if (changed.Count > 0)
            {
                db.Audit("listing.updated", listing.HostId, "listing", listing.Id, new Dictionary<string, string> { ["changed"] = string.Join(',', changed) });
            }
            await SaveAsync(cancellationToken);
            return TypedResults.Ok(ApiResponse.Ok(ToDto(listing)));
        }

        public async Task<Results<Ok<ApiResponse<ListingDto>>, BadRequest<ApiResponse<object>>, NotFound<ApiResponse<object>>>> SetStatusAsync(
            string id, StatusChange change, ClaimsPrincipal user, CancellationToken cancellationToken)
        {
            if (change.Status is not (ListingDto.Listed or ListingDto.Unlisted))
            {
                return TypedResults.BadRequest(ApiResponse.Fail("Status must be listed or unlisted"));
            }
            if (await FindOwnedAsync(id, user, cancellationToken) is not { } listing)
            {
                return TypedResults.NotFound(ApiResponse.Fail(NotFoundError));
            }

            var isListed = change.Status == ListingDto.Listed;
            if (listing.IsListed != isListed)
            {
                listing.IsListed = isListed;
                db.Audit(isListed ? "listing.listed" : "listing.unlisted", listing.HostId, "listing", listing.Id);
            }
            await SaveAsync(cancellationToken);
            return TypedResults.Ok(ApiResponse.Ok(ToDto(listing)));
        }

        // Someone else's listing reads as missing.
        private Task<Listing?> FindOwnedAsync(string id, ClaimsPrincipal user, CancellationToken cancellationToken)
        {
            var hostId = HostId(user);
            return db.Listings.SingleOrDefaultAsync(l => l.Id == id && l.HostId == hostId, cancellationToken);
        }

        private async Task SaveAsync(CancellationToken cancellationToken)
        {
            await db.SaveChangesAsync(cancellationToken);
            await cache.RemoveByTagAsync(StaysModule.CacheTag, cancellationToken);
        }
    }
}
