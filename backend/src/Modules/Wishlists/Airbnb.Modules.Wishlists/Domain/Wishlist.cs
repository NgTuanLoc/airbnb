namespace Airbnb.Modules.Wishlists;

internal sealed class Wishlist
{
    public required string Id { get; init; }

    public required string UserId { get; init; }

    public required string Name { get; init; }

    public DateTimeOffset CreatedAt { get; init; }

    public List<string> ListingIds { get; set; } = [];
}

internal sealed record WishlistDto(string Id, string Name, IReadOnlyList<string> ListingIds, DateTimeOffset CreatedAt)
{
    internal static WishlistDto From(Wishlist wishlist) => new(wishlist.Id, wishlist.Name, wishlist.ListingIds, wishlist.CreatedAt);
}
