using System.Text.Json.Serialization;
using Airbnb.Admin;
using Microsoft.AspNetCore.HttpOverrides;
using Scalar.AspNetCore;

// The operator console's backend (docs/superpowers/specs/2026-12-27-admin-console-design.md): signs the operator in with
// one password and forwards the SPA's reads to the API's admin endpoints and the audit trail with their keys, which the
// browser never sees.
var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();
// None of ServiceDefaults' resilience handlers: a read that fails comes back at once as a 502 and the SPA's query
// retries it, rather than the operator waiting through retries stacked on retries; a health check is one try in 2 s.
// The API is marked for evaluation (EXTEXP0001).
#pragma warning disable EXTEXP0001
builder.Services.ConfigureHttpClientDefaults(http => http.RemoveAllResilienceHandlers());
#pragma warning restore EXTEXP0001
// The OpenAPI document is the SPA's contract, so it says what goes over the wire: numbers are only numbers.
builder.Services.ConfigureHttpJsonOptions(options => options.SerializerOptions.NumberHandling = JsonNumberHandling.Strict);
builder.Services.AddOpenApi();
builder.AddSession();
builder.AddForwarding();
builder.AddServiceHealth();

var app = builder.Build();

// The browser's address from X-Forwarded-For, trusted only from loopback proxies (the default): the Vite dev server.
app.UseForwardedHeaders(new ForwardedHeadersOptions { ForwardedHeaders = ForwardedHeaders.XForwardedFor });
app.UseDefaultExceptionHandler();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.MapDefaultEndpoints();

// The API reference: /scalar, over /openapi/v1.json.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.MapSession();
app.MapForwarding();
app.MapServiceHealth();

await app.RunAsync();
