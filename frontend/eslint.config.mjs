import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // lib/test holds the in-memory fakes and fixtures that stand in for the API in unit tests; the app reads the API.
    ignores: ["**/*.test.ts", "**/*.test.tsx", "**/test-*.ts", "**/test-*.tsx", "lib/test/**", "vitest.setup.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/lib/test/**", "**/lib/test/**"],
              message: "lib/test is for tests: production code reads the API through getRepositories() and getAuthGateway().",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated test coverage reports.
    "coverage/**",
    // Generated from the API's OpenAPI document (npm run api:generate).
    "lib/api-client/generated/**",
  ]),
]);

export default eslintConfig;
