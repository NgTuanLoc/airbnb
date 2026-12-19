using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Airbnb.UnitTests.Api;

// What every service gets from Airbnb.ServiceDefaults: quiet framework logs, and one shape for unexpected errors.
public sealed class ServiceDefaultsTests
{
    private const string Sql = "Microsoft.EntityFrameworkCore.Database.Command";

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static bool LogsInformation(string category, string? configuredLevel = null)
    {
        var builder = Host.CreateApplicationBuilder();
        if (configuredLevel is not null)
        {
            builder.Configuration.AddInMemoryCollection([new($"Logging:LogLevel:{category}", configuredLevel)]);
        }
        builder.AddServiceDefaults();
        using var host = builder.Build();
        return host.Services.GetRequiredService<ILoggerFactory>().CreateLogger(category).IsEnabled(LogLevel.Information);
    }

    [Theory]
    [InlineData(Sql, false)]
    [InlineData("Microsoft.AspNetCore.Routing.EndpointMiddleware", false)]
    [InlineData("System.Net.Http.HttpClient.payments.LogicalHandler", false)]
    [InlineData("Airbnb.Payments.Anything", true)]
    public void Frameworks_log_warnings_only_and_our_code_information(string category, bool expected) =>
        Assert.Equal(expected, LogsInformation(category));

    [Fact]
    public void A_services_own_settings_win() => Assert.True(LogsInformation(Sql, "Information"));

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task An_unexpected_error_is_a_problem_with_its_trace_and_no_details(string environment)
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = environment });
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.AddServiceDefaults();
        await using var app = builder.Build();
        app.UseDefaultExceptionHandler();
        app.MapGet("/boom", string () => throw new InvalidOperationException("the database password is hunter2"));
        await app.StartAsync(Ct);
        using var client = new HttpClient { BaseAddress = new Uri(app.Urls.First()) };

        using var response = await client.GetAsync("/boom", Ct);
        var body = await response.Content.ReadAsStringAsync(Ct);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Contains(response.Headers.GetValues("X-Trace-Id").Single(), JsonDocument.Parse(body).RootElement.GetProperty("traceId").GetString());
        Assert.DoesNotContain("hunter2", body);
    }
}
