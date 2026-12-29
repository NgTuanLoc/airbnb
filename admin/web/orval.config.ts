import { defineConfig } from "orval";

// zod schemas of what the console reads, generated from the three contracts the backends' tests keep current
// (src/api/*.openapi.json): `npm run api:generate`. Never edited by hand; clean drops a schema's file with it.
const zodSchemas = (name: string) => ({
  input: `./src/api/${name}.openapi.json`,
  output: { schemas: { path: `./src/api/generated/${name}`, type: "zod" as const }, clean: true },
});

export default defineConfig({
  api: zodSchemas("api"),
  audit: zodSchemas("audit"),
  console: zodSchemas("console"),
});
