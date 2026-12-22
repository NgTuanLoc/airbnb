import { cookies } from "next/headers";
import type { z } from "zod";
import { envelopeSchema } from "@/lib/api-client/schemas";
import { traceHeaders } from "@/lib/api-routes/trace";
import { apiUrl } from "@/lib/api-base-url";
import { forwardedFor } from "@/lib/auth/client-ip";
import { SESSION_COOKIE } from "@/lib/auth/session";

const DEFAULT_TIMEOUT_MS = 5_000;

export interface ApiResult<T> {
  status: number;
  /** The envelope's data, validated by the call's schema; undefined when there's none or the envelope is invalid. */
  data: T | undefined;
  code: string | undefined;
  error: string | undefined;
  valid: boolean;
}

async function sessionToken(): Promise<string> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) throw new Error("No session for the API");
  return token;
}

/**
 * One call to the backend as the signed-in user: the session cookie's token is the bearer (unless `auth: false`), and the
 * visitor's IP and the trace go along. Returns the status and the parsed envelope.
 */
export async function apiCall<T extends z.ZodType>(
  baseUrl: string,
  method: string,
  path: string,
  schema: T,
  options: { body?: unknown; auth?: boolean; timeoutMs?: number } = {},
): Promise<ApiResult<z.infer<T>>> {
  const url = await apiUrl(path, baseUrl);
  const headers: Record<string, string> = { "content-type": "application/json", ...traceHeaders(), ...(await forwardedFor()) };
  if (options.auth !== false) headers.authorization = `Bearer ${await sessionToken()}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
  } catch (cause) {
    throw new Error(`${method} ${path} failed: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
  }
  const parsed = envelopeSchema(schema).safeParse(await response.json().catch(() => undefined));
  return {
    status: response.status,
    data: parsed.success ? (parsed.data.data as z.infer<T> | undefined) : undefined,
    code: parsed.success ? parsed.data.code : undefined,
    error: parsed.success ? parsed.data.error : undefined,
    valid: parsed.success,
  };
}

/** Names the call and the API's reason. */
export function apiError(result: ApiResult<unknown>, method: string, path: string): Error {
  const reason = result.error ? `: ${result.error}` : "";
  return new Error(`${method} ${path} failed with ${result.status}${reason}`);
}

/** The data of a 2xx answer; anything else throws. */
export function expectData<T>(result: ApiResult<T>, method: string, path: string): T {
  if (result.status >= 200 && result.status < 300 && result.valid && result.data !== undefined) return result.data;
  throw apiError(result, method, path);
}
