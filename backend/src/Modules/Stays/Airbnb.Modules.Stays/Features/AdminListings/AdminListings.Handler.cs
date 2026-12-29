using Airbnb.Modules.Stays.Data;
using Airbnb.SharedKernel;
using Microsoft.EntityFrameworkCore;

namespace Airbnb.Modules.Stays.Listings;

// The operator console's rooms: every listing, listed or not, in catalog order. Not cached: the console wants them as
// they are now.
internal static partial class AdminListings
{
    internal sealed class Handler(StaysDbContext db)
    {
        public Task<ApiResponse<IReadOnlyList<ListingDto>>> HandleAsync(Query query, CancellationToken cancellationToken) =>
            Filter(db.Listings.AsNoTracking(), query)
                .OrderBy(l => l.SortOrder)
                .ThenBy(l => l.Id)
                .Select(ListingDto.Projection)
                .ToPageAsync(query.Page, query.Limit, cancellationToken);
    }

    private static IQueryable<Listing> Filter(IQueryable<Listing> listings, Query query)
    {
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim().ToLowerInvariant();
#pragma warning disable CA1862 // EF translates ToLower() to SQL lower() and Contains to a literal match (% and _ aren't wildcards); a StringComparison has no SQL translation.
            listings = listings.Where(l => l.Title.ToLower().Contains(term) || l.Location.City.ToLower().Contains(term));
#pragma warning restore CA1862
        }

        if (query.Status is { } status)
        {
            var listed = status == ListingDto.Listed;
            listings = listings.Where(l => l.IsListed == listed);
        }

        if (!string.IsNullOrEmpty(query.HostId))
        {
            listings = listings.Where(l => l.HostId == query.HostId);
        }

        var ids = IdListAttribute.Parse(query.Ids);
        if (ids.Length > 0)
        {
            listings = listings.Where(l => ids.Contains(l.Id));
        }

        return listings;
    }
}
