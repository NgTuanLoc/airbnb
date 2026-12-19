// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import RootLayout from "./layout";

// The build has none of the server's settings: they're there once a request comes in.
vi.mock("next/server", () => ({
  connection: async () => {
    vi.stubEnv("UMAMI_URL", "http://umami.test");
    vi.stubEnv("UMAMI_WEBSITE_ID", "site-1");
    vi.stubEnv("DATA_SOURCE", "api");
    vi.stubEnv("API_HTTP", "http://api.test");
    vi.stubEnv("ASSISTANT_HTTP", "http://assistant.test");
  },
}));
vi.mock("next/script", () => ({ default: ({ src }: { src: string }) => <i data-script={src} /> }));
vi.mock("./fonts", () => ({ inter: { variable: "inter" } }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({}) }));

beforeEach(() => {
  for (const name of ["UMAMI_URL", "UMAMI_WEBSITE_ID", "DATA_SOURCE", "API_HTTP", "ASSISTANT_HTTP", "NOTIFICATIONS_HTTP"]) vi.stubEnv(name, "");
});
afterEach(() => vi.unstubAllEnvs());

test("every page waits for a request, so it has what the server's settings turn on", async () => {
  const html = renderToStaticMarkup(await RootLayout({ children: <p>Page</p> }));

  expect(html).toContain("http://umami.test/script.js");
  expect(html).toContain("Ask the assistant");
});
