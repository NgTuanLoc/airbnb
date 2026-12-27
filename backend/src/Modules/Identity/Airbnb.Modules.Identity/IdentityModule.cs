using System.Diagnostics.CodeAnalysis;
using Airbnb.Messaging;
using Airbnb.Modules.Identity.Data;
using Airbnb.Modules.Identity.External;
using Airbnb.SharedKernel.Persistence;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;

namespace Airbnb.Modules.Identity;

public static class IdentityModule
{
    internal const string Schema = "identity";

    [SuppressMessage("Sonar", "S1075", Justification = "A service-discovery name, resolved from configuration, not a location")]
    private const string AuditServiceUrl = "https+http://audit";

    public static IHostApplicationBuilder AddIdentityModule(this IHostApplicationBuilder builder)
    {
        builder.AddIdentityModuleDatabase();
        // The validation generator only registers request types for AddValidation() calls in this assembly.
        builder.Services.AddValidation();
        builder.Services.AddSingleton<IPasswordHasher<User>, PasswordHasher<User>>();
        builder.Services.AddMemoryCache();
        builder.Services.AddSingleton<LoginThrottle>();
        builder.Services.AddScoped<Register.Handler>();
        builder.Services.AddScoped<Login.Handler>();
        builder.Services
            .AddAuthentication(SessionAuthentication.Scheme)
            .AddScheme<AuthenticationSchemeOptions, SessionAuthenticationHandler>(SessionAuthentication.Scheme, configureOptions: null);
        builder.Services.AddAuthorization();
        builder.AddExternalLogins();
        // The audit service (an Aspire service-discovery name: https when it offers it, else http), for recent activity.
        builder.Services.AddHttpClient(RecentActivity.ClientName, client => client.BaseAddress = new Uri(AuditServiceUrl));
        // Checked here so a bad chat signing key fails the host at startup, not on the first token.
        _ = ChatToken.SigningKey(builder.Configuration);
        return builder;
    }

    // The module's outbox, for its audit events (the app publishes them: PublishAuditEvents). Here because the DbContext
    // is internal.
    public static MessagingBuilder AddIdentityMessaging(this MessagingBuilder messaging) =>
        messaging.AddOutbox<IdentityDbContext>();

    public static IHostApplicationBuilder AddIdentityModuleDatabase(this IHostApplicationBuilder builder) =>
        builder.AddModuleDbContext<IdentityDbContext>(Schema, IdentityDbContext.SeedAsync);

    public static IEndpointRouteBuilder MapIdentityEndpoints(this IEndpointRouteBuilder api)
    {
        Register.Map(api);
        Login.Map(api);
        Logout.Map(api);
        Me.Map(api);
        ListProviders.Map(api);
        StartExternalLogin.Map(api);
        CompleteExternalLogin.Map(api);
        ListConnections.Map(api);
        RemoveConnection.Map(api);
        // Only with the audit service's key: without it the endpoint doesn't exist (404).
        if (api.ServiceProvider.GetRequiredService<IConfiguration>()["Audit:ServiceKey"] is { Length: > 0 } auditKey)
        {
            RecentActivity.Map(api, auditKey);
        }
        // Only when chat is on: without a signing key the endpoint doesn't exist (404).
        if (ChatToken.SigningKey(api.ServiceProvider.GetRequiredService<IConfiguration>()) is { } chatKey)
        {
            ChatToken.Map(api, chatKey);
        }
        return api;
    }

    // The operator console's reads; Program.cs maps them under /api/admin, behind the admin key.
    public static IEndpointRouteBuilder MapIdentityAdminEndpoints(this IEndpointRouteBuilder admin)
    {
        AdminAccounts.Map(admin);
        return admin;
    }

    // Google, GitHub and SSO sign-in (OAuth spec §1). Misconfigured providers fail the host at startup.
    private static void AddExternalLogins(this IHostApplicationBuilder builder)
    {
        builder.Services.AddOptions<ExternalLoginOptions>().BindConfiguration(ExternalLoginOptions.SectionName).ValidateOnStart();
        builder.Services.AddSingleton<IValidateOptions<ExternalLoginOptions>, ExternalLoginOptionsValidator>();
        // GitHub's API refuses requests without a User-Agent.
        builder.Services.AddHttpClient(ExternalHttp.ClientName, client => client.DefaultRequestHeaders.UserAgent.ParseAdd("airbnb-clone"));
        builder.Services.AddSingleton<ExternalProviders>();
        builder.Services.AddScoped<StartExternalLogin.Handler>();
        builder.Services.AddScoped<CompleteExternalLogin.Handler>();
    }
}
