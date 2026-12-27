using System.Diagnostics;

namespace Airbnb.Admin;

// One service's light: healthy (its /health answered 2xx), unhealthy (it answered something else) or down (no answer
// within 2 s).
public sealed record ServiceStatusDto(string Name, string Status, int LatencyMs);

// GET /api/services: every service in Admin:Services (names service discovery resolves), checked at once.
internal static class ServiceHealth
{
    public const string Client = "health";
    public static readonly TimeSpan Timeout = TimeSpan.FromSeconds(2);

    public static void AddServiceHealth(this WebApplicationBuilder builder) =>
        builder.Services.AddHttpClient(Client, client => client.Timeout = Timeout);

    public static IEndpointRouteBuilder MapServiceHealth(this IEndpointRouteBuilder app)
    {
        var names = app.ServiceProvider.GetRequiredService<IConfiguration>().GetSection("Admin:Services").Get<string[]>() ?? [];
        app.MapGet("/api/services", async (IHttpClientFactory clients, CancellationToken cancellationToken) =>
            {
                var client = clients.CreateClient(Client);
                return TypedResults.Ok(await Task.WhenAll(names.Select(name => CheckAsync(client, name, cancellationToken))));
            })
            .RequireAuthorization()
            .Produces(StatusCodes.Status401Unauthorized);
        return app;
    }

    private static async Task<ServiceStatusDto> CheckAsync(HttpClient client, string name, CancellationToken cancellationToken)
    {
        var watch = Stopwatch.StartNew();
        try
        {
            using var response = await client.GetAsync($"https+http://{name}/health", cancellationToken);
            return new(name, response.IsSuccessStatusCode ? "healthy" : "unhealthy", (int)watch.ElapsedMilliseconds);
        }
        // Whatever kept the answer away (refused, timed out, a name service discovery can't resolve), unless the operator left.
        catch (Exception) when (!cancellationToken.IsCancellationRequested)
        {
            return new(name, "down", (int)watch.ElapsedMilliseconds);
        }
    }
}
