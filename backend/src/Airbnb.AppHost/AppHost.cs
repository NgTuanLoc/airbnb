using System.Diagnostics.CodeAnalysis;
using System.Net.Http.Json;
using Airbnb.AppHost;
using Aspire.Hosting.Azure;
using Aspire.Hosting.Yarp.Transforms;

[assembly: SuppressMessage("Sonar", "S3776", Justification = "The app model reads top to bottom in one file; its branches are the few differences between aspire run and the cluster")]

// The whole app, top to bottom. `aspire run` runs it locally with the dashboard; `aspire deploy` puts it on Docker
// Desktop's Kubernetes cluster, where `isCluster` (publish mode) switches what can't run there (Extensions.cs has the
// cluster plumbing). Containers are persistent, so `aspire run` keeps their data between runs.
var builder = DistributedApplication.CreateBuilder(args);
var isCluster = builder.IsLocalCluster();
var cluster = builder.AddLocalCluster();

// ---- Backing services ----

// The browsing tools (pgweb, Kafka UI, Mongo Express, Open WebUI) and the optional extras (Keycloak, Umami, dab) wait
// for their Start button in the dashboard (or `aspire resource <name> start`), so a run takes only what the app needs.

var postgres = builder.AddPostgres("postgres")
    .WithDataVolume()
    .WithLifetime(ContainerLifetime.Persistent)
    .WithPgWeb(pgweb => pgweb.WithExplicitStart());
var db = postgres.AddDatabase("airbnb");

var redis = builder.AddRedis("redis")
    .WithLifetime(ContainerLifetime.Persistent);

// Listing views (Insights module): the listing-views topic, browsable in Kafka UI. A data volume, so the log outlives
// runs and "Rebuild view stats" has history to replay.
var kafka = builder.AddKafka("kafka")
    .WithKafkaUI(ui => ui.WithLifetime(ContainerLifetime.Persistent).WithExplicitStart())
    .WithDataVolume()
    .WithLifetime(ContainerLifetime.Persistent);

// The chat service's store, browsable in Mongo Express. GLIBC_TUNABLES: MongoDB 8's tcmalloc breaks on Linux 6.19+'s
// rseq changes (SERVER-121912) and the image hands rseq to tcmalloc (rseq=0); rseq=1 keeps it in glibc.
var mongo = builder.AddMongoDB("mongo")
    .WithEnvironment("GLIBC_TUNABLES", "glibc.pthread.rseq=1")
    .WithDataVolume()
    .WithLifetime(ContainerLifetime.Persistent)
    .WithMongoExpress(express => express.WithLifetime(ContainerLifetime.Persistent).WithExplicitStart());

// A fake inbox with a web UI: the notification service's emails land here.
var mailpit = builder.AddMailPit("mailpit")
    .WithLifetime(ContainerLifetime.Persistent)
    .OnLocalClusterPort(LocalCluster.MailpitPort);

// The AMQP broker (Airbnb.Messaging), the "messaging" connection: LavinMQ by default, RabbitMQ with Messaging:Broker = RabbitMQ.
// Both speak AMQP 0-9-1, so the services never know which one they got. LavinMQ takes fixed ports 5672 and 15672 (UI).
// The volume keeps waiting messages (retries, error queues) when the container is replaced.
var broker = builder.Configuration["Messaging:Broker"] ?? "LavinMQ";
IResourceBuilder<IResourceWithConnectionString> messaging = broker.ToLowerInvariant() switch
{
    "lavinmq" => builder.AddLavinMQ("messaging").WithDataVolume("airbnb-lavinmq-data").WithLifetime(ContainerLifetime.Persistent),
    "rabbitmq" => builder.AddRabbitMQ("messaging").WithManagementPlugin().WithDataVolume().WithLifetime(ContainerLifetime.Persistent),
    _ => throw new InvalidOperationException($"Messaging:Broker must be LavinMQ or RabbitMQ, not '{broker}'"),
};

// Host photos (originals and processed): the `blobs` connection. `aspire run`: Aspire's Azure Storage emulator. The
// cluster has no Azure to provision an account in, so it runs Azurite itself, with an account key generated for it
// (letters and digits: 64 of them are valid base64, which Azurite and the storage SDKs expect).
IResourceBuilder<IResourceWithConnectionString> blobs;
IResourceBuilder<IResource> storageServer;
IResourceBuilder<AzureStorageResource>? azureStorage = null;
if (!isCluster)
{
    azureStorage = builder.AddAzureStorage("storage")
        .RunAsEmulator(azurite => azurite.WithDataVolume().WithLifetime(ContainerLifetime.Persistent));
    blobs = azureStorage.AddBlobs("blobs");
    storageServer = azureStorage;
}
else
{
    const string anyAddress = "0.0.0.0";
    var account = LocalCluster.StorageAccount;
    var accountKey = builder.AddGeneratedKey("storage-account-key", minLength: 64);
    var azurite = builder.AddContainer("storage", "mcr.microsoft.com/azure-storage/azurite", "3.35.0")
        .WithArgs("azurite", "--blobHost", anyAddress, "--queueHost", anyAddress, "--tableHost", anyAddress, "--skipApiVersionCheck")
        .WithEnvironment("AZURITE_ACCOUNTS", ReferenceExpression.Create($"{account}:{accountKey}"))
        .WithEndpoint(targetPort: 10000, name: "blob", scheme: "http")
        .WithEndpoint(targetPort: 10001, name: "queue", scheme: "http")
        .WithEndpoint(targetPort: 10002, name: "table", scheme: "http")
        .WithVolume("storage-data", "/data");
    blobs = builder.AddConnectionString("blobs", ReferenceExpression.Create(
        $"DefaultEndpointsProtocol=http;AccountName={account};AccountKey={accountKey};"
        + $"BlobEndpoint={azurite.GetEndpoint("blob")}/{account};"
        + $"QueueEndpoint={azurite.GetEndpoint("queue")}/{account};"
        + $"TableEndpoint={azurite.GetEndpoint("table")}/{account};"));
    storageServer = azurite;
}

// ---- Shared secrets: generated once (user secrets) and passed to both sides ----

var paymentsServiceKey = builder.AddGeneratedKey("payments-service-key");
var auditServiceKey = builder.AddGeneratedKey("audit-service-key");
var chatServiceKey = builder.AddGeneratedKey("chat-service-key");
var chatTokenKey = builder.AddGeneratedKey("chat-token-key");
var insightsAdminKey = builder.AddGeneratedKey("insights-admin-key");
var notificationsAdminKey = builder.AddGeneratedKey("notifications-admin-key");
var acmeClientSecret = builder.AddGeneratedKey("sso-acme-client-secret");
var paymentProviderKey = builder.AddGeneratedKey("payment-provider-key"); // the payment service's API key at the provider
var paymentWebhookSecret = builder.AddGeneratedKey("payment-webhook-secret"); // what the provider signs webhooks with
var adminApiKey = builder.AddGeneratedKey("admin-api-key"); // the admin console's key to the API's /api/admin endpoints
var adminPassword = builder.AddGeneratedKey("admin-password"); // what the operator signs in to the admin console with

// ---- Payments (services/payments) ----

// The fake payment provider, a stand-in for Stripe. Its commands do what the real one's dashboard and the guest's bank
// would: resend a webhook (a duplicate the payment service must ignore) and dispute a charge.
var paymentProvider = builder.AddDotnetProject("payment-provider", "../../../services/payments/src/Airbnb.PaymentProvider", o => o.LaunchProfileName = "http")
    .WithEnvironment("Provider__ApiKey", paymentProviderKey)
    .WithEnvironment("Provider__WebhookSecret", paymentWebhookSecret)
    .AsHttpApi()
    .WithAdminCommand("/events/resend-latest", "Resend the latest webhook", paymentProviderKey, keyHeader: "X-Api-Key", options: new HttpCommandOptions
    {
        Description = "Send the most recent webhook again, with the same event id: the payment service changes nothing",
        IconName = "ArrowRepeatAll",
    })
    // The booking id is an argument: a field in the dashboard, or `aspire resource payment-provider dispute --bookingId "…"`.
    .WithAdminCommand("/disputes", "Dispute a payment", paymentProviderKey, commandName: "dispute", keyHeader: "X-Api-Key", options: new HttpCommandOptions
    {
        Description = "Play the guest's bank contesting a booking's succeeded charge",
        IconName = "Warning",
        Arguments = [new InteractionInput { Name = "bookingId", Label = "Booking id", InputType = InputType.Text, Required = true, MaxLength = 40 }],
        PrepareRequest = context =>
        {
            context.Request.Content = JsonContent.Create(new { reference = context.Arguments.GetString("bookingId") });
            return Task.CompletedTask;
        },
    });

// The monolith charges, reads and voids payments over HTTP with a shared key; the service refunds cancelled bookings
// it hears about on the broker, and announces outcomes there ("payment-events" exchange) for Bookings.
var paymentsDb = postgres.AddDatabase("paymentsdb", "payments");
var payments = builder.AddDotnetProject("payments", "../../../services/payments/src/Airbnb.Payments", o => o.LaunchProfileName = "http")
    .WithReference(paymentsDb).WaitFor(paymentsDb)
    .WithReference(messaging).WaitFor(messaging)
    .WithReference(paymentProvider).WaitFor(paymentProvider)
    .WithEnvironment("Payments__ServiceKey", paymentsServiceKey)
    .WithEnvironment("Payments__ProviderKey", paymentProviderKey)
    .WithEnvironment("Payments__WebhookSecret", paymentWebhookSecret)
    .AsHttpApi();
paymentProvider.WithEnvironment("Provider__WebhookUrl", ReferenceExpression.Create($"{payments.GetEndpoint("http")}/webhooks/provider"));

// ---- Audit trail (services/audit) ----

// Keeps who did what to which thing, append-only. The API's modules and the payment service record AuditEvents through
// their outboxes on the "audit-events" exchange; the service's queue there persists with the broker. The API reads a
// guest's own account activity from it with the key, without waiting for it: the site runs without its audit trail.
var auditDb = postgres.AddDatabase("auditdb", "audit");
var audit = builder.AddDotnetProject("audit", "../../../services/audit/src/Airbnb.Audit", o => o.LaunchProfileName = "http")
    .WithReference(auditDb).WaitFor(auditDb)
    .WithReference(messaging).WaitFor(messaging)
    .WithEnvironment("Audit__ServiceKey", auditServiceKey)
    .AsHttpApi();

// ---- Chat (services/chat) and the gateway ----

// Two instances that reach each other's connections through the Redis backplane. The only service the browser talks
// to directly: through the gateway, with a token the API signs. The Next server starts conversations with its key.
var chatDb = mongo.AddDatabase("chatdb", "chat");
var chat = builder.AddDotnetProject("chat", "../../../services/chat/src/Airbnb.Chat", o => o.LaunchProfileName = "http")
    .WithReference(chatDb).WaitFor(chatDb)
    .WithReference(redis).WaitFor(redis)
    .WithEnvironment("Chat__ServiceKey", chatServiceKey)
    .WithEnvironment("Chat__TokenKey", chatTokenKey)
    .WithReplicas(2)
    .AsHttpApi();

// One address for what the browser reaches, routed by path (WebSockets included); only chat so far. A browser's hub
// URL carries its chat token (WebSockets take no headers) and Information logs carry full URLs, so it logs at Warning.
// (One Default: the image has no appsettings.json, and Helm can't address a variable named after a dotted category.)
var gateway = builder.AddYarp("gateway")
    .WithConfiguration(yarp => yarp.AddRoute("/chat/{**catch-all}", chat).WithTransformPathRemovePrefix("/chat"))
    .WithEnvironment("Logging__LogLevel__Default", "Warning")
    .OnLocalClusterPort(LocalCluster.GatewayPort);

// ---- The API (src/Airbnb.Api) ----

// Applies every module's migrations and inserts missing seeds, then exits. In the cluster it runs as a Job.
var migrations = builder.AddDotnetProject("migrations", "../Airbnb.MigrationService")
    .WithReference(db).WaitFor(db)
    .RunsOnceOnLocalCluster();

// Claude's read-only view of the database: Data API builder's MCP endpoint at http://localhost:5050/mcp (.mcp.json).
// dab-config.json lists the tables it shows (identity, outboxes and offsets stay out); it checks them at startup, so it
// waits for the migrations.
if (!isCluster)
{
    builder.AddDataAPIBuilder("dab", 5050, Path.Combine(builder.AppHostDirectory, "dab-config.json"))
        .WithImageTag("2.1.7")
        .WithReference(db)
        .WaitForCompletion(migrations)
        .WithExplicitStart();
}

// The http profile only: an HTTPS endpoint would need a dev certificate, which CI runners don't have.
var api = builder.AddDotnetProject("api", "../Airbnb.Api", o => o.LaunchProfileName = "http")
    .WithReference(db).WaitFor(db)
    .WithReference(redis).WaitFor(redis)
    .WithReference(messaging).WaitFor(messaging)
    .WithReference(blobs).WaitFor(storageServer)
    .WithReference(kafka).WaitFor(kafka)
    .WithReference(payments).WaitFor(payments)
    .WithReference(audit)
    .WaitForCompletion(migrations)
    .WithEnvironment("Payments__ServiceKey", paymentsServiceKey)
    .WithEnvironment("Audit__ServiceKey", auditServiceKey)
    .WithEnvironment("Identity__ChatToken__SigningKey", chatTokenKey)
    .WithEnvironment("Insights__AdminKey", insightsAdminKey)
    .WithEnvironment("Admin__Key", adminApiKey)
    .AsHttpApi()
    .WithAdminCommand("/api/insights/rebuild", "Rebuild view stats", insightsAdminKey, new HttpCommandOptions
    {
        Description = "Wipe the listing view counts and recount them from the start of the Kafka topic",
        ConfirmationMessage = "Wipe the view counts and replay every view from Kafka?",
        IconName = "ArrowSync",
    });

// k6's traffic comes from one container IP and the smoke test's from loopback, so `aspire run` lifts the per-IP limits
// out of reach: the stress and breakpoint tests look for the API's limit, not the limiter's.
if (builder.ExecutionContext.IsRunMode)
{
    api.WithEnvironment("RateLimiting__ReadsPerMinute", "1000000")
        .WithEnvironment("RateLimiting__WritesPerMinute", "1000000")
        .WithEnvironment("RateLimiting__ViewsPerMinute", "1000000");
}

// Real Google and GitHub sign-in, once both credentials are in this project's user secrets (README). Only then: an unset
// parameter would hold every `aspire run` at a prompt.
foreach (var provider in new[] { "Google", "GitHub" })
{
    if (string.IsNullOrWhiteSpace(builder.Configuration[$"Identity:{provider}:ClientId"])
        || string.IsNullOrWhiteSpace(builder.Configuration[$"Identity:{provider}:ClientSecret"]))
    {
        continue;
    }
    var name = provider.ToLowerInvariant();
    api.WithEnvironment($"Identity__External__{provider}__ClientId",
            builder.AddParameterFromConfiguration($"{name}-client-id", $"Identity:{provider}:ClientId"))
        .WithEnvironment($"Identity__External__{provider}__ClientSecret",
            builder.AddParameterFromConfiguration($"{name}-client-secret", $"Identity:{provider}:ClientSecret", secret: true));
}

// Blob-triggered on each original the API stores. `aspire run` hosts it through the Functions integration (needs the
// Core Tools, `func`, on the PATH); the cluster runs its container image against the cluster's Azurite.
if (azureStorage is not null)
{
    builder.AddAzureFunctionsProject("photo-processor", "../Airbnb.Functions/Airbnb.Functions.csproj")
        .WithHostStorage(azureStorage)
        .WithReference(blobs)
        .WaitFor(storageServer);
}
else
{
    builder.AddDotnetProject("photo-processor", "../Airbnb.Functions")
        .WithEnvironment("FUNCTIONS_WORKER_RUNTIME", "dotnet-isolated")
        .WithEnvironment("AzureWebJobsStorage", blobs.Resource.ConnectionStringExpression)
        .WithReference(blobs)
        .WaitFor(storageServer);
}

// ---- The frontend (frontend/) ----

// Port 3000, the e2e suite's default address (frontend/playwright.config.ts). `aspire run` starts
// `next dev`; the cluster runs Next's standalone server from a generated image, on Node 24 like CI.
var frontend = builder.AddNextJsApp("frontend", "../../../frontend")
    .WithDockerfileBaseImage("node:24-slim", "node:24-alpine")
    .WithHttpEndpoint(port: LocalCluster.FrontendPort, env: "PORT")
    .WithReference(api).WaitFor(api)
    // Next starts conversations straight on the chat service (the browser reaches the hub through the gateway).
    .WithEnvironment("CHAT_HTTP", chat.GetEndpoint("http"))
    .WithEnvironment("CHAT_SERVICE_KEY", chatServiceKey)
    .OnLocalClusterPort(LocalCluster.FrontendPort);

// The URLs a browser uses, which services hand out (email links, OAuth redirects, the chat hub). `aspire run`: each
// endpoint's browser origin (localhost, even for a container). The cluster: the ports Docker Desktop opens.
var frontendUrl = isCluster
    ? ReferenceExpression.Create($"{LocalCluster.FrontendUrl}")
    : ReferenceExpression.Create($"{frontend.GetEndpoint("http").PrimaryBrowserOrigin}");
var gatewayUrl = isCluster
    ? ReferenceExpression.Create($"{LocalCluster.GatewayUrl}")
    : ReferenceExpression.Create($"{gateway.GetEndpoint("http").PrimaryBrowserOrigin}");

// ---- The assistant (services/assistant) ----

// The assistant's tools read the catalog from the API's public endpoints: listings, the search and quotes.
var assistant = builder.AddDotnetProject("assistant", "../../../services/assistant/src/Airbnb.Assistant", o => o.LaunchProfileName = "http")
    .WithEnvironment("Assistant__CatalogUrl", api.GetEndpoint("http"))
    .AsHttpApi();

// Assistant:Dummy=true runs it without a model (no Ollama container, no download): every question gets a fixed answer,
// streamed word by word, which is enough to check the stream end to end on a machine short of memory.
if (bool.TryParse(builder.Configuration["Assistant:Dummy"], out var dummyModel) && dummyModel)
{
    assistant.WithEnvironment("Assistant__Dummy", "true");
}
// Assistant:ClaudeCode=true answers with the Claude Code CLI signed in on this machine (`claude -p`, Haiku), on the
// developer's own subscription: for a local demo only, never deployed. No Ollama either.
else if (bool.TryParse(builder.Configuration["Assistant:ClaudeCode"], out var claudeCode) && claudeCode)
{
    assistant.WithEnvironment("Assistant__ClaudeCode", "true");
}
else
{
    // A local model on Ollama, downloaded once into the data volume (about 2 GB for the default). Assistant:Model swaps
    // it; Assistant:Gpu=true uses an NVIDIA GPU (it fails to start without one). Open WebUI chats with the same models.
    var ollama = builder.AddOllama("ollama")
        .WithOpenWebUI(ui => ui.WithLifetime(ContainerLifetime.Persistent).WithImageTag("v0.12.4").WithExplicitStart())
        .WithDataVolume()
        .WithLifetime(ContainerLifetime.Persistent);
    if (bool.TryParse(builder.Configuration["Assistant:Gpu"], out var useGpu) && useGpu)
    {
        ollama.WithGPUSupport();
    }
    var modelName = builder.Configuration["Assistant:Model"] ?? "qwen2.5:3b";
    var model = ollama.AddModel("assistant-model", modelName);
    ollama.PullsModelOnLocalCluster(modelName); // Aspire downloads it under `aspire run`; in the cluster a Job asks Ollama to pull it.
    assistant.WithReference(model).WaitFor(model);
    // The cluster publisher renames ConnectionStrings__assistant-model to ..._assistant_model, which the client doesn't
    // read; it falls back to the Aspire:OllamaSharp section.
    if (isCluster)
    {
        assistant.WithEnvironment("Aspire__OllamaSharp__Endpoint", ollama.GetEndpoint("http"))
            .WithEnvironment("Aspire__OllamaSharp__SelectedModel", modelName);
    }
}
// Assistant:TrustedProxyNetworks (comma-separated CIDRs, e.g. your cluster's pod CIDR) lets the assistant trust
// X-Forwarded-For from the Next server when it isn't on loopback, as in the cluster, so each guest keeps their own rate
// limit. Unset, only loopback is trusted: right for `aspire run`; in the cluster every guest then shares one limit.
if (builder.Configuration["Assistant:TrustedProxyNetworks"] is { Length: > 0 } trustedProxyNetworks)
{
    assistant.WithEnvironment("Assistant__TrustedProxyNetworks", trustedProxyNetworks);
}

// ---- Notifications (services/notifications) ----

// Hears about bookings only through the broker and emails guests through Mailpit (with links to the frontend).
var notificationsDb = postgres.AddDatabase("notificationsdb", "notifications");
var notifications = builder.AddDotnetProject("notifications", "../../../services/notifications/src/Airbnb.Notifications", o => o.LaunchProfileName = "http")
    .WithReference(notificationsDb).WaitFor(notificationsDb)
    .WithReference(messaging).WaitFor(messaging)
    .WithReference(mailpit).WaitFor(mailpit)
    .WithEnvironment("Notifications__AdminKey", notificationsAdminKey)
    .WithEnvironment("Notifications__FrontendUrl", frontendUrl)
    .AsHttpApi()
    .WithAdminCommand("/reminders/send-due", "Send due reminders now", notificationsAdminKey, new HttpCommandOptions
    {
        Description = "Email every guest whose review reminder is still waiting, whatever their check-out date",
        IconName = "Mail",
    })
    // Shows a message on every open page (the frontend relays the service's Server-Sent Events). The message is an
    // argument: a field in the dashboard, or `aspire resource notifications broadcast --message "…"`.
    .WithAdminCommand("/broadcasts", "Broadcast a message", notificationsAdminKey, commandName: "broadcast", options: new HttpCommandOptions
    {
        Description = "Show a message on every page open on the site, right away",
        IconName = "Megaphone",
        // The service's limit too (BroadcastEndpoints.MaxLength).
        Arguments = [new InteractionInput { Name = "message", Label = "Message", InputType = InputType.Text, Required = true, MaxLength = 500 }],
        PrepareRequest = context =>
        {
            context.Request.Content = JsonContent.Create(new { text = context.Arguments.GetString("message") });
            return Task.CompletedTask;
        },
    });

frontend.WithEnvironment("CHAT_HUB_URL", ReferenceExpression.Create($"{gatewayUrl}/chat/hub"))
    .WithEnvironment("ASSISTANT_HTTP", assistant.GetEndpoint("http"))
    .WithEnvironment("NOTIFICATIONS_HTTP", notifications.GetEndpoint("http"));

// ---- The admin console (admin/) ----

// The operator's view of the running site: activity, rooms, bookings, income and accounts, read-only. Its backend holds
// the keys (the API's admin key, the audit service's) and signs the operator in with admin-password: the browser holds
// only its cookie. Each service's light is its /health, so the console references them all and waits for none.
// `aspire run` only: the local cluster has no operator yet.
if (!isCluster)
{
    var admin = builder.AddDotnetProject("admin", "../../../admin/src/Airbnb.Admin", o => o.LaunchProfileName = "http")
        .WithEnvironment("Admin__Password", adminPassword)
        .WithEnvironment("Admin__ApiKey", adminApiKey)
        .WithEnvironment("Admin__AuditKey", auditServiceKey)
        .WithEnvironment("Admin__SiteUrl", frontendUrl)
        .AsHttpApi();
    IResourceBuilder<IResourceWithServiceDiscovery>[] watched = [api, audit, payments, paymentProvider, notifications, chat, assistant];
    for (var i = 0; i < watched.Length; i++)
    {
        admin.WithReference(watched[i]).WithEnvironment($"Admin__Services__{i}", watched[i].Resource.Name);
    }

    // Port 3001, beside the site's 3000. Vite hands /api to the console's backend (admin/web/vite.config.ts).
    builder.AddViteApp("admin-web", "../../../admin/web")
        .WithEndpoint("http", endpoint => endpoint.Port = 3001)
        .WithHttpHealthCheck("/")
        .WithReference(admin).WaitFor(admin)
        .WithUrlForEndpoint("http", url => url.DisplayText = "Admin console");
}

// ---- Sign-in ----

// Identity providers send the browser back to the frontend's callback route, which hands the code to the API.
api.WithEnvironment("Identity__External__RedirectBaseUrl", ReferenceExpression.Create($"{frontendUrl}/api/auth/callback"));

// Enterprise SSO demo: Keycloak plays Acme Corp's identity provider for @acme.test emails (alex@acme.test). The realm
// file reads its client secret and redirect URI from the environment, so the secret is generated, not committed. The
// realm is bind-mounted under `aspire run` and baked into a derived image in the cluster (no host folders there).
var keycloak = builder.AddKeycloak("keycloak")
    .WithLifetime(ContainerLifetime.Persistent)
    .WithExplicitStart()
    .WithEnvironment("ACME_CLIENT_SECRET", acmeClientSecret)
    .WithEnvironment("ACME_REDIRECT_URI", ReferenceExpression.Create($"{frontendUrl}/api/auth/callback/sso-acme"));
ReferenceExpression keycloakUrl;
if (!isCluster)
{
    keycloak.WithRealmImport("./Realms");
    keycloakUrl = ReferenceExpression.Create($"{keycloak.GetEndpoint("http")}");
}
else
{
    var image = keycloak.Resource.Annotations.OfType<ContainerImageAnnotation>().Single();
    keycloak.WithDockerfile("./Realms")
        .WithBuildArg("KEYCLOAK_IMAGE", $"{image.Registry}/{image.Image}:{image.Tag}")
        .WithKeycloakOverHttp(LocalCluster.KeycloakUrl);
    keycloakUrl = ReferenceExpression.Create($"{LocalCluster.KeycloakUrl}");
}

// The browser and the API reach Keycloak at the same URL, so the issuer the API checks is the one tokens carry.
api.WithEnvironment("Identity__External__Sso__acme__Name", "Acme Corp")
    .WithEnvironment("Identity__External__Sso__acme__Domains__0", "acme.test")
    .WithEnvironment("Identity__External__Sso__acme__Authority", ReferenceExpression.Create($"{keycloakUrl}/realms/acme"))
    .WithEnvironment("Identity__External__Sso__acme__ClientId", "airbnb")
    .WithEnvironment("Identity__External__Sso__acme__ClientSecret", acmeClientSecret)
    .WithEnvironment("Identity__External__Sso__acme__RequireHttpsMetadata", "false")
    .ReachesKeycloak();

// ---- `aspire run` only: web analytics and the load test (both need this machine) ----

if (builder.ExecutionContext.IsRunMode)
{
    // Umami (cookieless page views) in its own database; login admin / umami. Add the site there (domain localhost)
    // and put its website id in user secrets as Umami:WebsiteId: the frontend loads the tracker once it has one.
    var umami = builder.AddUmami("umami")
        .WithPostgreSQL(postgres.AddDatabase("umamidb"))
        .WithExplicitStart();
    frontend.WithEnvironment("UMAMI_URL", umami.GetEndpoint("http"));
    if (builder.Configuration["Umami:WebsiteId"] is { Length: > 0 } websiteId)
    {
        frontend.WithEnvironment("UMAMI_WEBSITE_ID", websiteId);
    }

    // k6 (perf/k6): the load test as `k6`, the other tests (perf/k6/<test>.js) as its children `k6-<test>`, each
    // started from the dashboard's Start button (or `aspire resource k6-smoke start`). The password is kept in user
    // secrets: the k6 users registered once must log in again. Each run writes perf/k6/reports (gitignored):
    // <test>.html (its summary, copied to index.html, the last run's) and <test>-dashboard.html (k6's charts); k6 runs
    // as non-root, hence the open mode off Windows. No vus/duration here: they'd replace the scripts' scenarios.
    var k6Password = builder.AddResource(
        ParameterResourceBuilderExtensions.CreateDefaultPasswordParameter(builder, "k6-user-password", special: false));
    var reports = Directory.CreateDirectory(Path.Combine(builder.AppHostDirectory, "../../perf/k6/reports")).FullName;
    if (!OperatingSystem.IsWindows())
    {
        File.SetUnixFileMode(reports, (UnixFileMode)0b111_111_111);
    }
    var k6Report = builder.AddContainer("k6-report", "nginx", "1.29-alpine")
        .WithBindMount(reports, "/usr/share/nginx/html", isReadOnly: true)
        .WithHttpEndpoint(targetPort: 80)
        .WithUrlForEndpoint("http", url => url.DisplayText = "Last run's report");
    IResourceBuilder<K6Resource> AddK6Test(string name, string test) => builder.AddK6(name)
        .WithBindMount("../../perf/k6", "/scripts", isReadOnly: true)
        .WithBindMount(reports, "/reports")
        .WithScript($"/scripts/{test}.js")
        .WithEnvironment("API_URL", api.GetEndpoint("http"))
        .WithEnvironment("K6_USER_PASSWORD", k6Password)
        .WithEnvironment("K6_WEB_DASHBOARD", "true")
        .WithEnvironment("K6_WEB_DASHBOARD_HOST", "0.0.0.0")
        .WithEnvironment("K6_WEB_DASHBOARD_EXPORT", $"/reports/{test}-dashboard.html")
        .WithHttpEndpoint(targetPort: 5665, name: "dashboard")
        .WithUrlForEndpoint("dashboard", url => url.DisplayText = "Live dashboard (while running)")
        .WithUrl($"{k6Report.GetEndpoint("http")}/{test}.html", "Last report")
        .WaitFor(api)
        .WithExplicitStart();
    var k6 = AddK6Test("k6", "load");
    k6Report.WithParentRelationship(k6);
    foreach (var test in new[] { "smoke", "stress", "spike", "soak", "breakpoint", "bookings" })
    {
        AddK6Test($"k6-{test}", test).WithParentRelationship(k6);
    }
    // The chat test reaches the hub through the gateway, as a browser does, and starts conversations as the Next
    // server does: straight to chat, with the service key.
    AddK6Test("k6-chat", "chat").WithParentRelationship(k6)
        .WithEnvironment("GATEWAY_URL", gateway.GetEndpoint("http"))
        .WithEnvironment("CHAT_URL", chat.GetEndpoint("http"))
        .WithEnvironment("CHAT_SERVICE_KEY", chatServiceKey)
        .WaitFor(gateway)
        .WaitFor(chat);
}

builder.UsePersistentVolumes(cluster);
await builder.Build().RunAsync();
