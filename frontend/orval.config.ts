import { defineConfig } from "orval";

// zod schemas of the API's DTOs and envelopes, generated from its OpenAPI document (lib/api-client/openapi.json, which
// the backend's ApiContractTests keep current): `npm run api:generate`. Never edited by hand.
export default defineConfig({
  api: {
    input: "./lib/api-client/openapi.json",
    // clean: a schema the API drops loses its file too.
    output: { schemas: { path: "./lib/api-client/generated", type: "zod" }, clean: true },
  },
});
