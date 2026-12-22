using System.ComponentModel.DataAnnotations;

namespace Airbnb.Modules.Wishlists;

internal static partial class MyWishlists
{
    // public for the validation generator; still invisible outside the assembly because the class is internal. The name's
    // trimmed length is the handler's.
    public sealed record NewWishlist([property: Required(AllowEmptyStrings = true)] string? Name, [property: StringLength(50)] string? ListingId);

    public sealed record SavedListing([property: Required, StringLength(50)] string? ListingId);
}
