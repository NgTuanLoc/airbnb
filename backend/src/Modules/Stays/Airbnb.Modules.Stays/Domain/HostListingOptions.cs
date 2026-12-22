using System.Text.RegularExpressions;

namespace Airbnb.Modules.Stays.Listings;

// What a host may pick: the choices the frontend's host listing form offers (frontend/lib/host/options.ts). This copy decides.
internal static partial class HostListingOptions
{
    internal sealed record HostCity(string Id, string Name, string Country, double Lat, double Lng);

    // The six cities the site knows, with coordinates, so a host listing gets a map pin without geocoding.
    internal static readonly HostCity[] Cities =
    [
        new("wilmington", "Wilmington", "USA", 34.22, -77.94),
        new("athens", "Athens", "Greece", 37.98, 23.72),
        new("aspen", "Aspen", "USA", 39.19, -106.82),
        new("malibu", "Malibu", "USA", 34.03, -118.69),
        new("kyoto", "Kyoto", "Japan", 35.01, 135.77),
        new("lisbon", "Lisbon", "Portugal", 38.72, -9.14),
    ];

    internal static readonly string[] PropertyTypes =
        ["Entire home", "Entire cabin", "Entire villa", "Entire apartment", "Entire cottage", "Tiny home", "Private room"];

    internal static readonly string[] Categories =
        ["Cabins", "Beachfront", "Countryside", "Amazing views", "Tiny homes", "Lakefront", "Trending"];

    internal static readonly string[] Amenities =
        ["Wifi", "Kitchen", "Free parking", "Self check-in", "Air conditioning", "Washer", "Pool", "Hot tub", "Workspace", "Pets allowed"];

    internal const int MaxPhotos = 5;

    internal static HostCity? City(string id) => Array.Find(Cities, city => city.Id == id);

    // A gallery photo (the seed listings' image host, which the frontend's next/image allows) or an upload the API serves.
    // JSON can put a null in the list.
    internal static bool IsPhoto(string? photo) =>
        photo is not null && (photo.StartsWith("https://images.unsplash.com/", StringComparison.Ordinal) || UploadedPhoto().IsMatch(photo));

    [GeneratedRegex(@"^/api/photos/[0-9a-f]{32}\z")]
    private static partial Regex UploadedPhoto();
}
