using System.Net.Http.Json;
using System.Text.Json;
using Airbnb.SharedKernel;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Airbnb.Api.Tests.Admin;

// The operator console's reads: an API with Admin:Key set, and GETs that send the key.
internal static class AdminRequests
{
    public const string Key = "test-admin-key";

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public static WebApplicationFactory<Program> WithAdminKey(this WebApplicationFactory<Program> factory, string? key = Key) =>
        factory.WithWebHostBuilder(builder => builder.UseSetting(AdminKey.Setting, key));

    public static async Task<HttpResponseMessage> GetAsync(HttpClient client, string path, string? key = Key)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        if (key is not null)
        {
            request.Headers.Add(AdminKey.Header, key);
        }
        return await client.SendAsync(request, Ct);
    }

    // A successful page's data and meta.
    public static async Task<(JsonElement Data, JsonElement Meta)> PageAsync(HttpClient client, string path)
    {
        using var response = await GetAsync(client, path);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        Assert.True(response.IsSuccessStatusCode, $"{(int)response.StatusCode} {body}");
        return (body.GetProperty("data"), body.GetProperty("meta"));
    }

    public static string[] Ids(this JsonElement items) =>
        [.. items.EnumerateArray().Select(item => item.GetProperty("id").GetString()!)];
}
