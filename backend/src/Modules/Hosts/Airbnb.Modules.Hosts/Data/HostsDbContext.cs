using Airbnb.SharedKernel.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Airbnb.Modules.Hosts.Data;

internal sealed class HostsDbContext(DbContextOptions<HostsDbContext> options) : DbContext(options)
{
    public DbSet<HostProfile> Hosts => Set<HostProfile>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(HostsModule.Schema);

        modelBuilder.Entity<HostProfile>(host =>
        {
            host.ToTable("hosts");
            host.Property(h => h.Id).HasMaxLength(50);
        });
    }

    // Runs inside MigrateAsync.
    internal static Task SeedAsync(HostsDbContext db, CancellationToken cancellationToken) =>
        SeedData.InsertAsync<HostProfile>(db, "hosts.json", cancellationToken);
}

// Lets `dotnet ef migrations add` build the context without a running host.
internal sealed class HostsDbContextFactory : IDesignTimeDbContextFactory<HostsDbContext>
{
    public HostsDbContext CreateDbContext(string[] args) => new(ModuleDatabase.DesignTimeOptions<HostsDbContext>(HostsModule.Schema));
}
