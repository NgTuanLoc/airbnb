using Airbnb.SharedKernel.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Airbnb.Modules.Wishlists.Data;

internal sealed class WishlistsDbContext(DbContextOptions<WishlistsDbContext> options) : DbContext(options)
{
    public DbSet<Wishlist> Wishlists => Set<Wishlist>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(WishlistsModule.Schema);

        modelBuilder.Entity<Wishlist>(wishlist =>
        {
            wishlist.ToTable("wishlists");
            wishlist.Property(w => w.Id).HasMaxLength(50);
            wishlist.Property(w => w.UserId).HasMaxLength(50);
            wishlist.Property(w => w.Name).HasMaxLength(MyWishlists.MaxNameLength);
            wishlist.HasIndex(w => w.UserId);
        });
    }

    // Nothing to seed: every list is a guest's own.
    internal static Task SeedAsync(WishlistsDbContext db, CancellationToken cancellationToken) => Task.CompletedTask;
}

// Lets `dotnet ef migrations add` build the context without a running host.
internal sealed class WishlistsDbContextFactory : IDesignTimeDbContextFactory<WishlistsDbContext>
{
    public WishlistsDbContext CreateDbContext(string[] args) => new(ModuleDatabase.DesignTimeOptions<WishlistsDbContext>(WishlistsModule.Schema));
}
