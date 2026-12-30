using System.Text.RegularExpressions;

namespace Airbnb.Modules.Stays.Listings;

// What a host may pick: the choices the frontend's host listing form offers (frontend/lib/host/options.ts). This copy decides.
internal static partial class HostListingOptions
{
    internal sealed record HostCity(string Id, string Name, string Country, double Lat, double Lng);

    // The cities the site knows (cities.json), with coordinates, so a host listing gets a map pin without geocoding.
    internal static readonly HostCity[] Cities =
    [
        new("wilmington", "Wilmington", "USA", 34.22, -77.94),
        new("athens", "Athens", "Greece", 37.98, 23.72),
        new("aspen", "Aspen", "USA", 39.19, -106.82),
        new("malibu", "Malibu", "USA", 34.03, -118.69),
        new("kyoto", "Kyoto", "Japan", 35.01, 135.77),
        new("lisbon", "Lisbon", "Portugal", 38.72, -9.14),
        new("rome", "Rome", "Italy", 41.9, 12.48),
        new("paris", "Paris", "France", 48.86, 2.34),
        new("ubud", "Ubud", "Indonesia", -8.51, 115.26),
        new("tulum", "Tulum", "Mexico", 20.21, -87.46),
        new("queenstown", "Queenstown", "New Zealand", -45.02, 168.69),
        new("cape-town", "Cape Town", "South Africa", -33.95, 18.46),
    ];

    internal static readonly string[] PropertyTypes =
        ["Entire home", "Entire cabin", "Entire villa", "Entire apartment", "Entire loft", "Entire cottage", "Tiny home", "Private room"];

    internal static readonly string[] Categories =
        ["Cabins", "Beachfront", "Countryside", "Amazing views", "Tiny homes", "Lakefront", "Trending"];

    internal static readonly string[] Amenities =
    [
        "Wifi", "Kitchen", "Free parking", "Self check-in", "Air conditioning", "Heating", "Washer", "Dryer", "TV", "Workspace",
        "Pool", "Hot tub", "Sauna", "Indoor fireplace", "Fire pit", "Patio or balcony", "BBQ grill", "Outdoor shower",
        "Beach access", "Lake access", "Breakfast", "EV charger", "Pets allowed",
        "Smoke alarm", "Carbon monoxide alarm", "Fire extinguisher", "First aid kit",
    ];

    internal const int MaxPhotos = 20;

    // The rooms a photo can show, in the order the photo tour shows them.
    internal static readonly string[] Rooms =
        ["Living room", "Kitchen", "Dining area", "Bedroom", "Bathroom", "Workspace", "Exterior", "Patio", "Pool", "Garden", "View"];

    internal static HostCity? City(string id) => Array.Find(Cities, city => city.Id == id);

    // A gallery photo (the seed listings' image host, which the frontend's next/image allows) or an upload the API serves.
    // JSON can put a null in the list.
    internal static bool IsPhoto(string? photo) =>
        photo is not null && (photo.StartsWith("https://images.unsplash.com/", StringComparison.Ordinal) || UploadedPhoto().IsMatch(photo));

    [GeneratedRegex(@"^/api/photos/[0-9a-f]{32}\z")]
    private static partial Regex UploadedPhoto();
}
