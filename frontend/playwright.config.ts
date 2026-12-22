import { defineConfig, devices } from "@playwright/test";

// Against the Aspire stack: `aspire run` in backend/ serves the frontend on localhost:3000, and the AppHost smoke test
// runs this suite against the stack it starts (E2E_BASE_URL, E2E_API_URL for the API, E2E_KEYCLOAK once Keycloak runs).
// Pages compile on first use under `next dev` and every write goes through the API, hence the longer timeouts.
export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  // One `next dev` and one stack serve every worker: Playwright's default (half the CPU's threads) opened 16 browsers here,
  // enough to run the machine out of memory beside the stack. CI's runner gets about 2 by default anyway.
  workers: 2,
  expect: { timeout: 10_000 },
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000" },
  projects: [
    { name: "desktop", testIgnore: /mobile\.spec\.ts/, use: { viewport: { width: 1280, height: 800 } } },
    { name: "mobile", testMatch: /(mobile|a11y)\.spec\.ts/, use: { ...devices["Pixel 7"] } },
  ],
});
