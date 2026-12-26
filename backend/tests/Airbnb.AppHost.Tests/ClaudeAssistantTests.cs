using Aspire.Hosting;
using Aspire.Hosting.ApplicationModel;
using Aspire.Hosting.Testing;

namespace Airbnb.AppHost.Tests;

// Assistant:Claude=true runs the assistant on Claude: no Ollama, and the API key as a secret parameter. Dummy off, since
// it wins over Claude and a developer's user secrets may turn it on.
public sealed class ClaudeAssistantTests
{
    [Fact]
    public async Task The_claude_assistant_runs_without_ollama_and_asks_for_its_key()
    {
        var appHost = await DistributedApplicationTestingBuilder.CreateAsync<Projects.Airbnb_AppHost>(
            ["--Assistant:Claude=true", "--Assistant:Dummy=false"], TestContext.Current.CancellationToken);

        Assert.DoesNotContain(appHost.Resources, r => r.Name.StartsWith("ollama", StringComparison.Ordinal) || r.Name == "assistant-model");
        var key = Assert.IsType<ParameterResource>(Assert.Single(appHost.Resources, r => r.Name == "anthropic-api-key"));
        Assert.True(key.Secret);
    }
}
