import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { ApiError, getJson } from "./client";
import { ServiceStatusDto, SessionDto } from "./generated/console";

export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: () => getJson("/api/session", SessionDto),
});

// Every service's light, every 15 s.
export const servicesQuery = queryOptions({
  queryKey: ["services"],
  queryFn: () => getJson("/api/services", z.array(ServiceStatusDto)),
  refetchInterval: 15_000,
});

export type SignInResult = "ok" | "wrong" | "too-many";

export async function signIn(password: string): Promise<SignInResult> {
  const response = await fetch("/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });
  if (response.ok) return "ok";
  if (response.status === 401) return "wrong";
  if (response.status === 429) return "too-many";
  throw new ApiError("The console's backend isn't answering. Try again in a moment.", response.status);
}

export async function signOut(): Promise<void> {
  await fetch("/api/session", { method: "DELETE" });
}

// Where to go after signing in: a path in the console, never another site ("//host" and "/\host" are other sites too).
export function safeNext(next: string | undefined): string {
  if (!next?.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
}
