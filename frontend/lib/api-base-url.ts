import { connection } from "next/server";

/** The backend's base URL (API_HTTP, which Aspire sets), read on every call; empty in the build, which has none. */
export function apiBaseUrl(): string {
  return process.env.API_HTTP ?? "";
}

/**
 * `path` on the API at `baseUrl`. The API's address is a setting of the server that runs, and its data is live, so this
 * waits for a request: a prerender stops here, and what called it renders per request (Cache Components).
 */
export async function apiUrl(path: string, baseUrl: string): Promise<URL> {
  await connection();
  if (!baseUrl) throw new Error("API_HTTP must be the backend's base URL (Aspire sets it)");
  return new URL(path, baseUrl);
}
