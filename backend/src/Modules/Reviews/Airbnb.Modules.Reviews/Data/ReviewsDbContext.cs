using Airbnb.Messaging;
using Airbnb.SharedKernel.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Airbnb.Modules.Reviews.Data;

internal sealed class ReviewsDbContext(DbContextOptions<ReviewsDbContext> options) : DbContext(options)
{
    public DbSet<Review> Reviews => Set<Review>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(ReviewsModule.Schema);
        modelBuilder.AddOutbox();

        modelBuilder.Entity<Review>(review =>
        {
            review.ToTable("reviews");
            review.Property(r => r.Id).HasMaxLength(50);
            review.Property(r => r.SubjectType).HasMaxLength(20);
            review.Property(r => r.SubjectId).HasMaxLength(50);
            review.Property(r => r.BookingId).HasMaxLength(40);
            review.Property(r => r.AuthorId).HasMaxLength(40);
            // One review per stay, also when two arrive at once; Postgres lets the seeds' nulls repeat.
            review.HasIndex(r => r.BookingId).IsUnique();
            // Serves a guest's own reviews.
            review.HasIndex(r => r.AuthorId);
            // Serves "reviews of one subject, newest first".
            review.HasIndex(r => new { r.SubjectId, r.CreatedAt }).IsDescending(false, true);
        });
    }

    // Runs inside MigrateAsync.
    internal static Task SeedAsync(ReviewsDbContext db, CancellationToken cancellationToken) =>
        SeedData.InsertAsync<Review>(db, "reviews.json", cancellationToken);
}

// Lets `dotnet ef migrations add` build the context without a running host.
internal sealed class ReviewsDbContextFactory : IDesignTimeDbContextFactory<ReviewsDbContext>
{
    public ReviewsDbContext CreateDbContext(string[] args) =>
        new(ModuleDatabase.DesignTimeOptions<ReviewsDbContext>(ReviewsModule.Schema));
}
