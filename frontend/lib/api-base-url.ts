/** The backend's base URL, which Aspire sets as API_HTTP. Server-only; reads the env on every call. */
export function apiBaseUrl(): string {
  const baseUrl = process.env.API_HTTP;
  if (!baseUrl) throw new Error("API_HTTP must be the backend's base URL (Aspire sets it)");
  return baseUrl;
}
