using Airbnb.Admin;
using Microsoft.AspNetCore.HttpOverrides;
using Scalar.AspNetCore;

// The operator console's backend (docs/superpowers/specs/2026-12-27-admin-console-design.md): signs the operator in with
// one password and forwards the SPA's reads to the API's admin endpoints and the audit trail with their keys, which the
// browser never sees.
var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();
builder.Services.AddOpenApi();
builder.AddSession();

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

await app.RunAsync();
