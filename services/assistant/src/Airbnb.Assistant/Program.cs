using System.Threading.RateLimiting;
using Airbnb.Assistant.Ask;
using Airbnb.Assistant.Tools;
using Microsoft.AspNetCore.HttpOverrides;
using Scalar.AspNetCore;

// The assistant (docs/superpowers/specs/2026-10-29-assistant-design.md): answers guests' questions with the AppHost's
// Ollama model, grounded by read-only tools over the API's public catalog. Stateless: the page sends the
// conversation each time.
var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();
builder.Services.AddOpenApi();
// None of ServiceDefaults' resilience handlers on this service's two clients. The model's answer is one POST, never
// retried, that a cold model on a CPU can take longer than their 10 s per attempt to start: the answer's own timeout
// bounds it instead. A failed catalog lookup is told to the model at once (it says it can't check) rather than keeping
// the guest waiting through retries. The API is marked for evaluation (EXTEXP0001).
#pragma warning disable EXTEXP0001
builder.Services.ConfigureHttpClientDefaults(http => http.RemoveAllResilienceHandlers());
#pragma warning restore EXTEXP0001
builder.Services.AddSingleton(TimeProvider.System);

// Aspire's Ollama client integration (connection "assistant-model"), with tools run between the model's turns; or, with
// Assistant:Dummy, a fixed answer instead of a model (no Ollama at all); or, with Assistant:ClaudeCode, the Claude Code
// CLI signed in on this machine (a local demo on the developer's own subscription).
if (builder.Configuration.GetValue<bool>("Assistant:Dummy"))
{
    builder.Services.AddChatClient(new DummyChatClient()).UseAssistantPipeline();
}
else if (builder.Configuration.GetValue<bool>("Assistant:ClaudeCode"))
{
    builder.Services.AddChatClient(new ClaudeCodeChatClient(ClaudeCodeCli.RunAsync)).UseAssistantPipeline();
}
else
{
    builder.AddOllamaApiClient("assistant-model").AddChatClient().UseAssistantPipeline();
}

var catalogUrl = builder.Configuration["Assistant:CatalogUrl"]
    ?? throw new InvalidOperationException("Assistant:CatalogUrl is required: the API's address");
builder.Services.AddMemoryCache();
builder.Services.AddHttpClient<CatalogClient>(client =>
{
    client.BaseAddress = new Uri(catalogUrl);
    client.Timeout = TimeSpan.FromSeconds(10);
});
builder.Services.AddScoped<FoundListings>();
builder.Services.AddScoped<CatalogTools>();
builder.Services.AddTransient<Prompt>();

// Answers cost a model run each: a few a minute per browser IP (forwarded by the Next server in front).
var questionsPerMinute = builder.Configuration.GetValue("Assistant:QuestionsPerMinute", 10);
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy(AskEndpoint.RateLimitPolicy, context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = questionsPerMinute, Window = TimeSpan.FromMinutes(1) }));
});

var app = builder.Build();

// The browser's IP from X-Forwarded-For, trusted from the Next server only: loopback under `aspire run` (the default),
// plus the networks in Assistant:TrustedProxyNetworks (comma-separated CIDRs) where Next reaches this service from
// another address, as in the cluster. From any other caller the header is ignored, so a guest can't pick their own
// rate-limit bucket; without the cluster's network, every guest would share the Next pod's one bucket.
var forwarded = new ForwardedHeadersOptions { ForwardedHeaders = ForwardedHeaders.XForwardedFor };
foreach (var network in (app.Configuration["Assistant:TrustedProxyNetworks"] ?? "")
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
{
    forwarded.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(network));
}
app.UseForwardedHeaders(forwarded);
app.UseDefaultExceptionHandler();
app.UseRateLimiter();
app.MapDefaultEndpoints();

// The API reference: /scalar (the dashboard links there), over /openapi/v1.json.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.MapAsk();

await app.RunAsync();
