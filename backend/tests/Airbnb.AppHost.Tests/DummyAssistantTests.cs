using Aspire.Hosting;
using Aspire.Hosting.Testing;

namespace Airbnb.AppHost.Tests;

// Assistant:Dummy=true runs the assistant on a fixed answer: no Ollama container, no model download.
public sealed class DummyAssistantTests
{
    [Fact]
    public async Task The_dummy_assistant_runs_without_ollama()
    {
        var appHost = await DistributedApplicationTestingBuilder.CreateAsync<Projects.Airbnb_AppHost>(
            ["--Assistant:Dummy=true"], TestContext.Current.CancellationToken);

        Assert.DoesNotContain(appHost.Resources, r => r.Name.StartsWith("ollama", StringComparison.Ordinal) || r.Name == "assistant-model");
        Assert.Single(appHost.Resources, r => r.Name == "assistant");
    }
}
