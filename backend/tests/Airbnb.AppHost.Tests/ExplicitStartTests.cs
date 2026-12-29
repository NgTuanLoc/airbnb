using Aspire.Hosting;
using Aspire.Hosting.ApplicationModel;
using Aspire.Hosting.Testing;

namespace Airbnb.AppHost.Tests;

// `aspire run` starts what the app needs; the browsing tools and the optional extras wait for their Start button in the
// dashboard (or `aspire resource <name> start`), so a run takes less memory. These build the app model without starting it.
public sealed class ExplicitStartTests
{
    private static async Task<IResource> ResourceAsync(string name)
    {
        var ct = TestContext.Current.CancellationToken;
        // With the model, whatever the developer's user secrets say: Assistant:Dummy leaves Ollama and Open WebUI out.
        var appHost = await DistributedApplicationTestingBuilder.CreateAsync<Projects.Airbnb_AppHost>(["--Assistant:Dummy=false"], ct);
        return Assert.Single(appHost.Resources, r => r.Name == name);
    }

    [Theory]
    [InlineData("pgweb")]
    [InlineData("kafka-ui")]
    [InlineData("mongo-mongoexpress")]
    [InlineData("ollama-openwebui")]
    [InlineData("dab")]
    [InlineData("keycloak")]
    [InlineData("umami")]
    [InlineData("k6")]
    [InlineData("k6-smoke")]
    [InlineData("k6-stress")]
    [InlineData("k6-spike")]
    [InlineData("k6-soak")]
    [InlineData("k6-breakpoint")]
    [InlineData("k6-bookings")]
    [InlineData("k6-chat")]
    public async Task A_side_tool_waits_for_its_start_button(string name)
    {
        Assert.Contains((await ResourceAsync(name)).Annotations, a => a is ExplicitStartupAnnotation);
    }

    [Theory]
    [InlineData("postgres")]
    [InlineData("messaging")]
    [InlineData("api")]
    [InlineData("audit")]
    [InlineData("frontend")]
    public async Task What_the_app_needs_starts_with_it(string name)
    {
        Assert.DoesNotContain((await ResourceAsync(name)).Annotations, a => a is ExplicitStartupAnnotation);
    }
}
