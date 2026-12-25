using Airbnb.SharedKernel.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Airbnb.Modules.Experiences.Data;

internal sealed class ExperiencesDbContext(DbContextOptions<ExperiencesDbContext> options) : DbContext(options)
{
    internal const string ExperiencesTable = "experiences";

    public DbSet<Experience> Experiences => Set<Experience>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(ExperiencesModule.Schema);
        modelBuilder.MapAppliedReviews();

        modelBuilder.Entity<Experience>(experience =>
        {
            experience.ToTable(ExperiencesTable);
            experience.Property(e => e.Id).HasMaxLength(50);
            experience.ComplexProperty(e => e.Location);
            experience.Property(e => e.PricePerPerson).HasPrecision(10, 2);
            experience.Property(e => e.DurationHours).HasPrecision(4, 1);
            experience.Property(e => e.Rating).HasRatingPrecision();
        });
    }

    // Runs inside MigrateAsync.
    internal static Task SeedAsync(ExperiencesDbContext db, CancellationToken cancellationToken) =>
        SeedData.InsertAsync<Experience>(db, "experiences.json", cancellationToken);
}

// Lets `dotnet ef migrations add` build the context without a running host.
internal sealed class ExperiencesDbContextFactory : IDesignTimeDbContextFactory<ExperiencesDbContext>
{
    public ExperiencesDbContext CreateDbContext(string[] args) =>
        new(ModuleDatabase.DesignTimeOptions<ExperiencesDbContext>(ExperiencesModule.Schema));
}
