using System.Threading.RateLimiting;
using Anthropic;
using Airbnb.Assistant.Ask;
using Airbnb.Assistant.Tools;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.AI;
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
// Assistant:Dummy, a fixed answer instead of a model (no Ollama at all); or, with Assistant:Claude, Claude through the
// Anthropic SDK (ANTHROPIC_API_KEY, which the AppHost passes from its secret parameter).
if (builder.Configuration.GetValue<bool>("Assistant:Dummy"))
{
    builder.Services.AddChatClient(new DummyChatClient()).UseAssistantPipeline();
}
else if (builder.Configuration.GetValue<bool>("Assistant:Claude"))
{
    var apiKey = builder.Configuration["ANTHROPIC_API_KEY"];
    if (string.IsNullOrWhiteSpace(apiKey))
    {
        throw new InvalidOperationException("Assistant:Claude needs ANTHROPIC_API_KEY: a Claude Console API key");
    }
    builder.Services.AddChatClient(new AnthropicClient { ApiKey = apiKey }.AsIChatClient(AssistantChat.ClaudeModel))
        .UseClaudeOptions()
        .UseAssistantPipeline();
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

// The browser's IP from X-Forwarded-For, trusted only from loopback proxies (the default): the Next server.
app.UseForwardedHeaders(new ForwardedHeadersOptions { ForwardedHeaders = ForwardedHeaders.XForwardedFor });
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
