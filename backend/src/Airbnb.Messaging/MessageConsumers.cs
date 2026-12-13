using Microsoft.Extensions.Hosting;

namespace Airbnb.Messaging;

internal sealed class MessageConsumers : BackgroundService
{
    protected override Task ExecuteAsync(CancellationToken stoppingToken) => Task.CompletedTask;
}
