// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import RootLayout from "./layout";

vi.mock("./analytics", () => ({ Analytics: () => <i data-analytics /> }));
vi.mock("./fonts", () => ({ inter: { variable: "inter" } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

test("is a shell needing no request: the page, the assistant box and, in its own boundary, analytics", () => {
  const html = renderToStaticMarkup(RootLayout({ children: <p>Page</p> }));

  expect(html).toContain("<p>Page</p>");
  expect(html).toContain("Ask the assistant");
  expect(html).toContain("data-analytics");
});
