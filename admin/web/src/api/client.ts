import type { z } from "zod";

// The console's backend answered 401: the session is gone, and the router sends the operator to sign in.
export class Unauthorized extends Error {
  constructor() {
    super("The session ended");
    this.name = "Unauthorized";
  }
}

// Any other answer that isn't a success, with what the backend or the service behind it said.
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

// What went wrong, as the API's envelope ({ error }), a problem ({ title }) or the audit service (a string) says it.
function reason(body: unknown): string | undefined {
  if (typeof body === "string") return body;
  if (typeof body !== "object" || body === null) return undefined;
  const { error, title } = body as { error?: unknown; title?: unknown };
  if (typeof error === "string") return error;
  return typeof title === "string" ? title : undefined;
}

function fallbackReason(response: Response) {
  if (response.status >= 500) return "The console's backend isn't answering.";
  return response.statusText || `The console's backend answered ${response.status}.`;
}

// A GET through the console's backend, checked against the contract's schema.
export async function getJson<S extends z.ZodType>(path: string, schema: S): Promise<z.output<S>> {
  const response = await fetch(path, { headers: { accept: "application/json" } });
  if (response.status === 401) throw new Unauthorized();
  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok) throw new ApiError(reason(body) ?? fallbackReason(response), response.status);
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ApiError("The answer had an unexpected shape", response.status);
  return parsed.data;
}

// The item in the API's envelope.
export async function getData<S extends z.ZodType<{ data?: unknown }>>(
  path: string,
  schema: S,
): Promise<NonNullable<z.output<S>["data"]>> {
  const { data } = await getJson(path, schema);
  if (!data) throw new ApiError("The answer had an unexpected shape", 200);
  return data;
}

type PageMeta = { total: number; page: number; limit: number };
type PageEnvelope = z.ZodType<{ data?: readonly unknown[] | null; meta?: PageMeta | null }>;

export type Page<S extends PageEnvelope> = PageMeta & { items: NonNullable<z.output<S>["data"]> };

// One page of a list: its items and the envelope's paging.
export async function getPage<S extends PageEnvelope>(path: string, schema: S): Promise<Page<S>> {
  const envelope = await getJson(path, schema);
  return {
    items: envelope.data ?? [],
    total: envelope.meta?.total ?? 0,
    page: envelope.meta?.page ?? 1,
    limit: envelope.meta?.limit ?? 0,
  };
}

// "?a=1&b=2" from the values that are set; "" when none is.
export function queryString(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}
