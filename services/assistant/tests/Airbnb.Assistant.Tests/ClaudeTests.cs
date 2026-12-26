using Airbnb.Assistant.Ask;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.DependencyInjection;

namespace Airbnb.Assistant.Tests;

// Assistant:Claude=true answers with Claude through the Anthropic SDK's IChatClient, behind the same pipeline.
public sealed class ClaudeTests
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static WebApplicationFactory<Program> Claude(string? apiKey) =>
        new AssistantFactory().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Assistant:Claude", "true");
            if (apiKey is not null)
            {
                builder.UseSetting("ANTHROPIC_API_KEY", apiKey);
            }
        });

    [Fact]
    public async Task Claude_answers_with_haiku()
    {
        await using var factory = Claude("test-key");

        var model = factory.Services.GetRequiredService<IChatClient>();

        Assert.Equal("claude-haiku-5-5", model.GetService<ChatClientMetadata>()?.DefaultModelId);
    }

    [Fact]
    public async Task Claude_without_an_api_key_does_not_start()
    {
        await using var factory = Claude(apiKey: null);

        var error = Assert.Throws<InvalidOperationException>(() => factory.Services);

        Assert.Contains("ANTHROPIC_API_KEY", error.Message);
    }

    // Haiku rejects a temperature of its own, and its thinking counts against the output limit.
    [Fact]
    public async Task Claude_gets_no_temperature_and_room_to_think()
    {
        var model = new ScriptedChatClient(new ScriptedChatClient.Says("Hi"));
        using var claude = new ChatClientBuilder(model).UseClaudeOptions().Build();

        await claude.GetResponseAsync("Hello", new ChatOptions { Temperature = 0.2f, MaxOutputTokens = 400 }, Ct);

        var sent = Assert.Single(model.ReceivedOptions);
        Assert.Null(sent?.Temperature);
        Assert.Equal(AssistantChat.ClaudeMaxOutputTokens, sent?.MaxOutputTokens);
    }
}
