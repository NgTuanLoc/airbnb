// @vitest-environment node
import { connection } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import { Analytics } from "./analytics";

vi.mock("next/script", () => ({ default: ({ src }: { src: string }) => <i data-script={src} /> }));

afterEach(() => vi.unstubAllEnvs());

test("reads Umami's settings once a request comes: the build has none", async () => {
  vi.stubEnv("UMAMI_URL", "");
  vi.stubEnv("UMAMI_WEBSITE_ID", "");
  vi.mocked(connection).mockImplementationOnce(async () => {
    vi.stubEnv("UMAMI_URL", "http://umami.test");
    vi.stubEnv("UMAMI_WEBSITE_ID", "site-1");
  });

  const html = renderToStaticMarkup(await Analytics());

  expect(html).toContain("http://umami.test/script.js");
});

test("is nothing until Umami has the site", async () => {
  vi.stubEnv("UMAMI_URL", "http://umami.test");
  vi.stubEnv("UMAMI_WEBSITE_ID", "");

  expect(await Analytics()).toBeNull();
});
