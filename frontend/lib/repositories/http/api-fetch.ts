import type { z } from "zod";
import { envelopeSchema } from "@/lib/api-client/schemas";
import { traceHeaders } from "@/lib/api-routes/trace";
import { apiUrl } from "@/lib/api-base-url";
import { forwardedFor } from "@/lib/auth/client-ip";

const REQUEST_TIMEOUT_MS = 5_000;

/**
 * GETs a backend envelope and returns its validated `data`.
 * 404 resolves to null; any other failure throws an Error naming the path.
 * Skips Next's data cache: the backend caches.
 */
export async function apiFetch<T extends z.ZodType>(baseUrl: string, path: string, schema: T): Promise<z.infer<T> | null> {
  return (await fetchEnvelope(baseUrl, path, schema))?.data ?? null;
}

/** A paged GET, by `apiFetch`'s rules: its items, and how many there are in all (the envelope's meta). */
export async function apiFetchPage<T extends z.ZodType>(
  baseUrl: string,
  path: string,
  schema: T,
): Promise<{ items: z.infer<T>; total: number }> {
  const envelope = await fetchEnvelope(baseUrl, path, schema);
  if (!envelope?.meta) throw new Error(`GET ${path} returned no page`);
  return { items: envelope.data, total: envelope.meta.total };
}

async function fetchEnvelope<T extends z.ZodType>(
  baseUrl: string,
  path: string,
  schema: T,
): Promise<{ data: z.infer<T>; meta?: { total: number } } | null> {
  const url = await apiUrl(path, baseUrl);
  const forwarded = await forwardedFor();
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { ...traceHeaders(), ...forwarded },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    throw new Error(`GET ${path} failed: ${reason}`, { cause });
  }

  if (response.status === 404) {
    await response.body?.cancel();
    return null;
  }

  const body: unknown = await response.json().catch(() => undefined);
  const envelope = envelopeSchema(schema).safeParse(body);

  if (!response.ok) {
    const backendError = envelope.success && envelope.data.error ? `: ${envelope.data.error}` : "";
    throw new Error(`GET ${path} failed with ${response.status}${backendError}`);
  }
  if (!envelope.success) {
    throw new Error(`GET ${path} returned an invalid payload: ${envelope.error.message}`);
  }
  if (!envelope.data.success || envelope.data.data === undefined) {
    const reason = envelope.data.error ? `: ${envelope.data.error}` : "";
    throw new Error(`GET ${path} returned no data${reason}`);
  }
  return { data: envelope.data.data as z.infer<T>, meta: envelope.data.meta };
}
