using System.ComponentModel.DataAnnotations;
using Airbnb.SharedKernel;

namespace Airbnb.Modules.Bookings;

internal static partial class AdminBookings
{
    // public for the validation generator; still invisible outside the assembly because the class is internal.
    public sealed record Query(
        [property: AllowedValues(null, BookingStatus.Pending, BookingStatus.Confirmed, BookingStatus.Declined, BookingStatus.Cancelled)] string? Status,
        [property: StringLength(64)] string? ListingId,
        [property: StringLength(64)] string? GuestId,
        [property: IdList] string? Ids,
        [property: StringLength(100)] string? Search,
        DateOnly? CheckIn,
        [property: Range(1, Paging.MaxPage)] int Page = Paging.DefaultPage,
        [property: Range(1, Paging.MaxLimit)] int Limit = Paging.DefaultLimit);
}
