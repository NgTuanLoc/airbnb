using Airbnb.MigrationService;
using Airbnb.Modules.Bookings;
using Airbnb.Modules.Experiences;
using Airbnb.Modules.Hosts;
using Airbnb.Modules.Identity;
using Airbnb.Modules.Insights;
using Airbnb.Modules.Reviews;
using Airbnb.Modules.Services;
using Airbnb.Modules.Stays;
using Airbnb.Modules.Wishlists;

var builder = Host.CreateApplicationBuilder(args);

builder.AddServiceDefaults();
builder.AddNpgsqlDataSource("airbnb");

// Every module's database; each registers an IModuleMigrator that the worker runs.
builder.AddStaysModuleDatabase();
builder.AddHostsModuleDatabase();
builder.AddExperiencesModuleDatabase();
builder.AddServicesModuleDatabase();
builder.AddReviewsModuleDatabase();
builder.AddIdentityModuleDatabase();
builder.AddBookingsModuleDatabase();
builder.AddInsightsModuleDatabase();
builder.AddWishlistsModuleDatabase();

builder.Services.AddHostedService<MigrationWorker>();

await builder.Build().RunAsync();
