using System.ComponentModel.DataAnnotations;
using Airbnb.Modules.Experiences;
using Airbnb.Modules.Hosts;
using Airbnb.Modules.Reviews;
using Airbnb.Modules.Services;
using Airbnb.Modules.Stays;
using Airbnb.Modules.Stays.Cities;
using Airbnb.Modules.Stays.Listings;
using Airbnb.SharedKernel.Persistence;

namespace Airbnb.UnitTests;

// The seed files are edited by hand and refer to each other across modules, where no foreign key can check them.
public sealed class SeedDataTests
{
    // The assistant learns the site's cities and categories from this many listings (its CatalogClient.FacetsAsync).
    private const int AssistantPageSize = 50;

    // About 60 km: a cottage in the Vexin still counts as Paris.
    private const double MaxDegreesFromCity = 0.6;

    private static readonly IReadOnlyList<Listing> Listings = SeedData.Load<Listing>(typeof(StaysModule).Assembly, "listings.json");
    private static readonly IReadOnlyList<City> Cities = SeedData.Load<City>(typeof(StaysModule).Assembly, "cities.json");
    private static readonly IReadOnlyList<HostSeed> Hosts = SeedData.Load<HostSeed>(typeof(HostsModule).Assembly, "hosts.json");
    private static readonly IReadOnlyList<ReviewSeed> Reviews = SeedData.Load<ReviewSeed>(typeof(ReviewsModule).Assembly, "reviews.json");

    private static readonly IReadOnlyList<Subject> Stays = SeedData.Load<Subject>(typeof(StaysModule).Assembly, "listings.json");
    private static readonly IReadOnlyList<Subject> Experiences = SeedData.Load<Subject>(typeof(ExperiencesModule).Assembly, "experiences.json");
    private static readonly IReadOnlyList<Subject> Services = SeedData.Load<Subject>(typeof(ServicesModule).Assembly, "services.json");

    [Fact]
    public void Ratings_and_review_counts_are_what_the_seeded_reviews_add_up_to()
    {
        var ratings = Reviews.ToLookup(review => (review.SubjectType, review.SubjectId), review => (decimal)review.Rating);
        List<(string Type, Subject Seed)> subjects =
        [
            .. Stays.Select(seed => ("stay", seed)), .. Experiences.Select(seed => ("experience", seed)), .. Services.Select(seed => ("service", seed)),
        ];

        Assert.All(subjects, subject =>
        {
            var own = ratings[(subject.Type, subject.Seed.Id)].ToList();
            Assert.Equal(own.Count, subject.Seed.ReviewCount);
            Assert.Equal(Math.Round(own.DefaultIfEmpty().Average(), 2, MidpointRounding.AwayFromZero), subject.Seed.Rating);
        });
        Assert.Empty(ratings.Select(group => group.Key).Except(subjects.Select(subject => (subject.Type, subject.Seed.Id))));
    }

    // A stay's reviews rate six categories too (Airbnb's: cleanliness, accuracy, check-in, communication, location,
    // value), each within a star of the review's own; experiences and services have none.
    [Fact]
    public void Stay_reviews_rate_six_categories_near_their_stars()
    {
        Assert.All(Reviews, review =>
        {
            int?[] categories = [review.Cleanliness, review.Accuracy, review.CheckIn, review.Communication, review.Location, review.Value];
            if (review.SubjectType != "stay")
            {
                Assert.All(categories, category => Assert.Null(category));
                return;
            }

            Assert.All(categories, category =>
            {
                Assert.NotNull(category);
                Assert.InRange(category.Value, Math.Max(1, review.Rating - 1), Math.Min(5, review.Rating + 1));
            });
        });
    }

    [Fact]
    public void Reviews_are_all_different_and_so_are_their_ids()
    {
        Assert.Distinct(Reviews.Select(review => review.Id));
        Assert.Distinct(Reviews.Select(review => review.Body));
    }

    [Fact]
    public void Listings_pass_the_rules_for_a_hosts_own_listing()
    {
        Assert.All(Listings, listing =>
        {
            var city = Assert.Single(HostListingOptions.Cities, city => city.Name == listing.Location.City);
            var input = new HostListings.Input(
                listing.Title, listing.Description, listing.PropertyType, listing.Category, city.Id, listing.MaxGuests,
                listing.Bedrooms, listing.Beds, listing.Baths, listing.Amenities, listing.Photos, listing.PhotoRooms, (int)listing.PricePerNight,
                listing.Address, listing.Neighborhood, listing.CheckInFrom, listing.CheckInUntil, listing.CheckOutBy, listing.SmokingAllowed,
                listing.EventsAllowed, listing.QuietHoursFrom, listing.QuietHoursUntil, listing.CheckInInstructions, listing.MinNights,
                listing.WeeklyDiscount, listing.MonthlyDiscount);

            Validator.ValidateObject(input, new ValidationContext(input), validateAllProperties: true);
            Assert.Null(HostListings.Problem(input));
            Assert.Equal(city.Country, listing.Location.Country);
            Assert.Equal(city.Lat, listing.Location.Lat, MaxDegreesFromCity);
            Assert.Equal(city.Lng, listing.Location.Lng, MaxDegreesFromCity);
        });
    }

    // Every place says where it is and how to get in, and the API tests book l13–l16 for a night.
    [Fact]
    public void Listings_say_where_they_are_and_the_booking_tests_listings_take_one_night()
    {
        Assert.All(Listings, listing =>
        {
            Assert.EndsWith(listing.Location.City, listing.Address, StringComparison.Ordinal);
            Assert.NotEmpty(listing.CheckInInstructions);
            Assert.NotEmpty(listing.Neighborhood);
        });
        Assert.All(Listings.Where(listing => listing.Id is "l13" or "l14" or "l15" or "l16"), listing => Assert.Equal(1, listing.MinNights));
    }

    [Fact]
    public void Everything_is_in_a_city_the_site_knows_and_has_a_host_it_knows()
    {
        Assert.Equal(HostListingOptions.Cities.Select(city => (city.Id, city.Name)), Cities.Select(city => (city.Id, city.Name)));
        Assert.All(Cities, city => Assert.Equal(Listings.Count(listing => listing.Location.City == city.Name), city.ListingCount));

        Subject[] all = [.. Stays, .. Experiences, .. Services];
        Assert.Empty(all.Select(seed => seed.City ?? seed.Location!.City).Except(Cities.Select(city => city.Name)));
        Assert.Empty(Stays.Concat(Experiences).Select(seed => seed.HostId).Except(Hosts.Select(host => host.Id)));
    }

    [Fact]
    public void No_photo_or_portrait_is_used_twice()
    {
        Assert.Distinct(Stays.Concat(Experiences).Concat(Services).SelectMany(seed => seed.Photos).Concat(Cities.Select(city => city.Image)).Select(PhotoId));
        Assert.Distinct(Hosts.Select(host => PhotoId(host.Avatar)));
        // A reviewer keeps one face, and it isn't a host's.
        var reviewers = Reviews.Select(review => (review.AuthorName, Portrait: PhotoId(review.AuthorAvatar))).Distinct().ToList();
        Assert.Distinct(reviewers.Select(reviewer => reviewer.AuthorName));
        Assert.Distinct(reviewers.Select(reviewer => reviewer.Portrait).Concat(Hosts.Select(host => PhotoId(host.Avatar))));
    }

    [Fact]
    public void Lists_come_back_in_the_files_order_and_the_first_page_shows_every_city_and_category()
    {
        Assert.All([Stays, Experiences, Services], seeds => Assert.Equal(Enumerable.Range(0, seeds.Count), seeds.Select(seed => seed.SortOrder)));

        var firstPage = Listings.Take(AssistantPageSize).ToList();
        Assert.Equal(Cities.Select(city => city.Name).Order(), firstPage.Select(listing => listing.Location.City).Distinct().Order());
        Assert.Equal(HostListingOptions.Categories.Order(), firstPage.Select(listing => listing.Category).Distinct().Order());
    }

    private static string PhotoId(string url) => new Uri(url).AbsolutePath;

    // What the three catalogs share; a service has a plain City and no host.
    private sealed record Subject(
        string Id, IReadOnlyList<string> Photos, decimal Rating, int ReviewCount, int SortOrder, string? HostId, string? City, Place? Location);

    private sealed record Place(string City);

    private sealed record HostSeed(string Id, string Avatar);

    private sealed record ReviewSeed(
        string Id, string SubjectType, string SubjectId, string AuthorName, string AuthorAvatar, int Rating, string Body,
        int? Cleanliness, int? Accuracy, int? CheckIn, int? Communication, int? Location, int? Value);
}
