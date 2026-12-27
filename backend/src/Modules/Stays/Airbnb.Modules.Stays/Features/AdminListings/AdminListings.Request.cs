using System.ComponentModel.DataAnnotations;
using Airbnb.SharedKernel;

namespace Airbnb.Modules.Stays.Listings;

internal static partial class AdminListings
{
    // public for the validation generator; still invisible outside the assembly because the class is internal.
    public sealed record Query(
        [property: StringLength(100)] string? Search,
        [property: AllowedValues(null, ListingDto.Listed, ListingDto.Unlisted)] string? Status,
        [property: StringLength(64)] string? HostId,
        [property: IdList] string? Ids,
        [property: Range(1, Paging.MaxPage)] int Page = Paging.DefaultPage,
        [property: Range(1, Paging.MaxLimit)] int Limit = Paging.DefaultLimit);
}
