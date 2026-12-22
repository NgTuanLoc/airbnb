import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";
import { logError } from "@/lib/observability/log";

export type Failure = { ok: false; error: string };

/**
 * A Server Action's answer. Its failures are messages for the person: an error it threw would reach the browser without
 * its text (production builds hide it), or replace the page with the error page.
 */
export type ActionResult<T = null> = { ok: true; data: T } | Failure;

/** For an action that needs a session, without one. */
export const LOGGED_OUT: Failure = { ok: false, error: "Log in to continue" };

/**
 * Whether an id from the browser is safe in an API path. An action's arguments are whatever a client sends, not a URL
 * segment Next has normalized, and encodeURIComponent leaves "..", which the URL then resolves.
 */
export function isSafeId(id: unknown): id is string {
  return typeof id === "string" && /^[\w-]{1,100}$/.test(id);
}

/** The input's first problem: an action checks what it's sent, like any request. */
export function invalid(error: z.ZodError): Failure {
  return { ok: false, error: error.issues[0]?.message ?? "Invalid request" };
}

/** Runs an action's body: what it answers, or, when it throws (the API down), the error logged and a message to retry. */
export async function act<T>(name: string, run: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await run();
  } catch (error) {
    unstable_rethrow(error);
    logError(`${name} failed`, error);
    return { ok: false, error: "Something went wrong. Try again." };
  }
}
