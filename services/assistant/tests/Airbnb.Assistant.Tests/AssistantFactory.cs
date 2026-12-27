using System.Net.Http.Json;
using System.Text.Json;
using Airbnb.Assistant.Ask;
using Airbnb.Assistant.Tools;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.DependencyInjection;

namespace Airbnb.Assistant.Tests;

// The service with a fake catalog in place of the Next server and, in place of Ollama, either a scripted model or a
// fake Ollama endpoint behind the client Aspire's integration registers. The rest is real: the function-invocation
// pipeline, the tools, the prompt, the stream.
public sealed class AssistantFactory(
    IChatClient? model = null, FakeCatalog? catalog = null, int questionsPerMinute = 1000, HttpMessageHandler? ollama = null,
    bool dummy = false, string? trustedProxyNetworks = null)
    : WebApplicationFactory<Program>
{
    public static readonly DateTimeOffset Today = new(2030, 4, 20, 9, 0, 0, TimeSpan.Zero);

    public FakeCatalog Catalog { get; } = catalog ?? new FakeCatalog();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder
            .UseSetting("ConnectionStrings:assistant-model", "Endpoint=http://ollama.test;Model=qwen2.5:0.5b")
            .UseSetting("Assistant:CatalogUrl", "http://catalog.test")
            .UseSetting("Assistant:QuestionsPerMinute", questionsPerMinute.ToString())
            .UseSetting("Assistant:Dummy", dummy.ToString())
            .UseSetting("Assistant:TrustedProxyNetworks", trustedProxyNetworks);
        builder.ConfigureTestServices(services =>
        {
            if (model is not null)
            {
                services.AddChatClient(model).UseAssistantPipeline();
            }
            if (ollama is not null)
            {
                // Every client's endpoint but the catalog's (its own handler, below, wins): that leaves Ollama's.
                services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => ollama));
            }
            services.AddHttpClient<CatalogClient>().ConfigurePrimaryHttpMessageHandler(() => Catalog);
            services.AddSingleton<TimeProvider>(new FixedTime(Today));
        });
    }

    private sealed class FixedTime(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }
}

public static class Asking
{
    public static object Question(string text, string? listingId = null) => new
    {
        messages = new[] { new { role = "user", text } },
        listingId,
    };

    // The server-sent events of the answer: each frame's data, parsed, checked against the frame's event name.
    public static async Task<List<JsonElement>> EventsAsync(HttpResponseMessage response, CancellationToken ct)
    {
        Assert.Equal("text/event-stream", response.Content.Headers.ContentType?.MediaType);
        var body = await response.Content.ReadAsStringAsync(ct);
        return [.. body.Split("\n\n", StringSplitOptions.RemoveEmptyEntries).Select(frame =>
        {
            var lines = frame.Split('\n');
            var data = JsonElement.Parse(Assert.Single(lines, l => l.StartsWith("data: ", StringComparison.Ordinal))["data: ".Length..]);
            Assert.Contains($"event: {TypeOf(data)}", lines);
            return data;
        })];
    }

    public static string TypeOf(JsonElement e) => e.GetProperty("type").GetString()!;

    public static async Task<HttpResponseMessage> AskAsync(HttpClient client, object body, CancellationToken ct) =>
        await client.PostAsJsonAsync("/ask", body, ct);
}
