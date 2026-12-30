using System.Diagnostics.CodeAnalysis;
using Airbnb.Messaging;
using Airbnb.Modules.Bookings.Contracts;
using Airbnb.Modules.Bookings.Data;
using Airbnb.Modules.Bookings.Payments;
using Airbnb.SharedKernel.Persistence;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Airbnb.Modules.Bookings;

public static class BookingsModule
{
    internal const string Schema = "bookings";

    [SuppressMessage("Sonar", "S1075", Justification = "A service-discovery name, resolved from configuration, not a location")]
    private const string PaymentsServiceUrl = "https+http://payments";

    public static IHostApplicationBuilder AddBookingsModule(this IHostApplicationBuilder builder)
    {
        builder.AddBookingsModuleDatabase();
        // The validation generator only registers request types for AddValidation() calls in this assembly.
        builder.Services.AddValidation();
        builder.Services.AddScoped<CreateBooking.Handler>();
        builder.Services.AddScoped<GetQuote.Handler>();
        // Bad settings fail at startup: without the key every charge would be refused.
        if (string.IsNullOrEmpty(builder.Configuration["Payments:ServiceKey"]))
        {
            throw new InvalidOperationException("Payments:ServiceKey is required to charge bookings");
        }
        // An Aspire service-discovery name: https when the payment service offers it, else http.
        builder.Services.AddHttpClient(PaymentsClient.Name, client => client.BaseAddress = new Uri(PaymentsServiceUrl));
        builder.Services.AddSingleton<PaymentsClient>();
        // The payment service's events settle bookings; the reconciler is the backup for ones that never arrive.
        builder.Services.AddScoped<IBookingPayments, BookingPayments>();
        builder.Services.AddHostedService<PaymentReconciler>();
        // Reviews asks it who stayed where.
        builder.Services.AddScoped<IStayHistory, StayHistory>();
        return builder;
    }

    // The module's outbox and the events it publishes to the "booking-events" exchange, for whoever listens (the
    // notification and payment services). Here because the DbContext is internal.
    public static MessagingBuilder AddBookingsMessaging(this MessagingBuilder messaging) =>
        messaging.AddOutbox<BookingsDbContext>()
            .PublishToExchange<BookingConfirmed>("booking-confirmed", "booking-events")
            .PublishToExchange<BookingCancelled>("booking-cancelled", "booking-events");

    public static IHostApplicationBuilder AddBookingsModuleDatabase(this IHostApplicationBuilder builder) =>
        builder.AddModuleDbContext<BookingsDbContext>(Schema, BookingsDbContext.SeedAsync);

    public static IEndpointRouteBuilder MapBookingsEndpoints(this IEndpointRouteBuilder api)
    {
        CreateBooking.Map(api);
        GetAvailability.Map(api);
        GetQuote.Map(api);
        ListMyBookings.Map(api);
        ListHosting.Map(api);
        GetBooking.Map(api);
        CancelBooking.Map(api);
        return api;
    }

    // The operator console's reads; Program.cs maps them under /api/admin, behind the admin key.
    public static IEndpointRouteBuilder MapBookingsAdminEndpoints(this IEndpointRouteBuilder admin)
    {
        AdminBookings.Map(admin);
        AdminStays.Map(admin);
        IncomeReport.Map(admin);
        return admin;
    }
}
