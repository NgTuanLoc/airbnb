using Microsoft.Extensions.AI;

namespace Airbnb.Assistant.Ask;

public static class AssistantChat
{
    // A question plus a couple of lookups (search, then details or a quote) fits well within this.
    public const int MaxToolRounds = 4;

    // Claude (Assistant:Claude): the cheapest model, and room for its thinking, which counts against the output limit.
    public const string ClaudeModel = "claude-haiku-5-5";
    public const int ClaudeMaxOutputTokens = 2000;

    // The pipeline in front of the model: tools run automatically between the model's turns. Shared with the tests,
    // which put it in front of a scripted model instead of Ollama.
    public static ChatClientBuilder UseAssistantPipeline(this ChatClientBuilder builder) =>
        builder.UseFunctionInvocation(configure: client => client.MaximumIterationsPerRequest = MaxToolRounds);

    // Claude's request differs from a local model's: Haiku rejects a temperature of its own (400), and 400 output tokens
    // would leave its thinking no room to answer in.
    public static ChatClientBuilder UseClaudeOptions(this ChatClientBuilder builder) =>
        builder.ConfigureOptions(options =>
        {
            options.Temperature = null;
            options.MaxOutputTokens = ClaudeMaxOutputTokens;
        });
}
