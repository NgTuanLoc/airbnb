using Aspire.Hosting;
using Aspire.Hosting.Testing;

namespace Airbnb.AppHost.Tests;

// Assistant:ClaudeCode=true runs the assistant on the Claude Code CLI signed in on this machine: no Ollama. Dummy off,
// since it wins and a developer's user secrets may turn it on.
public sealed class ClaudeCodeAssistantTests
{
    [Fact]
    public async Task The_claude_code_assistant_runs_without_ollama()
    {
        var appHost = await DistributedApplicationTestingBuilder.CreateAsync<Projects.Airbnb_AppHost>(
            ["--Assistant:ClaudeCode=true", "--Assistant:Dummy=false"], TestContext.Current.CancellationToken);

        Assert.DoesNotContain(appHost.Resources, r => r.Name.StartsWith("ollama", StringComparison.Ordinal) || r.Name == "assistant-model");
        Assert.Single(appHost.Resources, r => r.Name == "assistant");
    }
}
