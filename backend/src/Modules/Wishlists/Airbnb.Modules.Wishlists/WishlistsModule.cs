using Airbnb.Modules.Wishlists.Data;
using Airbnb.SharedKernel.Persistence;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Airbnb.Modules.Wishlists;

public static class WishlistsModule
{
    internal const string Schema = "wishlists";

    public static IHostApplicationBuilder AddWishlistsModule(this IHostApplicationBuilder builder)
    {
        builder.AddWishlistsModuleDatabase();
        // The validation generator only registers request types for AddValidation() calls in this assembly.
        builder.Services.AddValidation();
        builder.Services.AddScoped<MyWishlists.Handler>();
        return builder;
    }

    public static IHostApplicationBuilder AddWishlistsModuleDatabase(this IHostApplicationBuilder builder) =>
        builder.AddModuleDbContext<WishlistsDbContext>(Schema, WishlistsDbContext.SeedAsync);

    public static IEndpointRouteBuilder MapWishlistsEndpoints(this IEndpointRouteBuilder api)
    {
        MyWishlists.Map(api);
        return api;
    }
}
