using Airbnb.Messaging;
using Airbnb.Modules.Stays.Cities;
using Airbnb.Modules.Stays.Listings;
using Airbnb.SharedKernel.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Airbnb.Modules.Stays.Data;

internal sealed class StaysDbContext(DbContextOptions<StaysDbContext> options) : DbContext(options)
{
    internal const string ListingsTable = "listings";

    public DbSet<Listing> Listings => Set<Listing>();

    public DbSet<City> Cities => Set<City>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(StaysModule.Schema);
        modelBuilder.MapAppliedReviews();
        // Audit events commit with the listing change they record.
        modelBuilder.AddOutbox();

        modelBuilder.Entity<Listing>(listing =>
        {
            listing.ToTable(ListingsTable);
            listing.Property(l => l.Id).HasMaxLength(50);
            listing.ComplexProperty(l => l.Location);
            listing.Property(l => l.PricePerNight).HasPrecision(10, 2);
            listing.Property(l => l.Rating).HasRatingPrecision();
            listing.Property(l => l.Baths).HasPrecision(4, 1);
            listing.Property(l => l.CityId).HasMaxLength(50);
            listing.Property(l => l.Neighborhood).HasMaxLength(HostListings.MaxNeighborhood);
            listing.Property(l => l.Address).HasMaxLength(HostListings.MaxAddress);
            listing.Property(l => l.CheckInInstructions).HasMaxLength(HostListings.MaxCheckInInstructions);
            listing.HasIndex(l => l.HostId);
        });

        modelBuilder.Entity<City>(city =>
        {
            city.ToTable("cities");
            city.Property(c => c.Id).HasMaxLength(50);
        });
    }

    // Runs inside MigrateAsync.
    internal static async Task SeedAsync(StaysDbContext db, CancellationToken cancellationToken)
    {
        await SeedData.InsertAsync<Listing>(db, "listings.json", cancellationToken);
        await SeedData.InsertAsync<City>(db, "cities.json", cancellationToken);
    }
}

// Lets `dotnet ef migrations add` build the context without a running host.
internal sealed class StaysDbContextFactory : IDesignTimeDbContextFactory<StaysDbContext>
{
    public StaysDbContext CreateDbContext(string[] args) => new(ModuleDatabase.DesignTimeOptions<StaysDbContext>(StaysModule.Schema));
}
