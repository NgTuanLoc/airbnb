import { defineConfig, devices } from "@playwright/test";

// The console end to end: the SPA (Vite, 3101) through its real backend (5301) to a fake API and audit service (5399)
// that answer from the unit tests' fixtures. Nothing here touches the site's own services or data.
const upstream = "http://localhost:5399";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3101", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    { command: "node e2e/fake-upstream.mjs", url: `${upstream}/health`, reuseExistingServer: false },
    {
      command: "dotnet run --project ../src/Airbnb.Admin --launch-profile http",
      url: "http://localhost:5301/health",
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        services__api__http__0: upstream,
        services__audit__http__0: upstream,
        Admin__Password: "e2e-password",
        Admin__ApiKey: "e2e-api-key",
        Admin__AuditKey: "e2e-audit-key",
        Admin__Services__0: "api",
        Admin__Services__1: "audit",
      },
    },
    {
      command: "npx vite --port 3101 --strictPort",
      url: "http://localhost:3101",
      reuseExistingServer: false,
      env: { services__admin__http__0: "http://localhost:5301" },
    },
  ],
});
