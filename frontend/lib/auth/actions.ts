"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { act, invalid, isSafeId, LOGGED_OUT, type ActionResult } from "@/lib/action-result";
import { logError } from "@/lib/observability/log";
import type { User } from "@/lib/types";
import { visitorIp } from "./client-ip";
import { getAuthGateway } from "./gateway";
import { safeNextPath } from "./next-path";
import { ACCOUNT_SECURITY_PATH, OAUTH_FLOW_COOKIE, encodeFlow, flowCookieOptions } from "./oauth-flow";
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from "./schemas";
import { SESSION_COOKIE, revokePreviousSession, sessionCookieOptions } from "./session";

/** Signs in: the gateway's token goes into the httpOnly session cookie, in place of (and revoking) the browser's old one. */
export async function logIn(input: LoginInput): Promise<ActionResult<User>> {
  return act("Logging in", async () => {
    const parsed = loginSchema.safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    const result = await getAuthGateway().login(parsed.data, { clientIp: await visitorIp() });
    if (!result.ok) return { ok: false, error: result.error };
    await startSession(result.session.token);
    return { ok: true, data: result.session.user };
  });
}

/** Creates the account and signs it in, like logIn. */
export async function register(input: RegisterInput): Promise<ActionResult<User>> {
  return act("Registering", async () => {
    const parsed = registerSchema.safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    const { name, email, password } = parsed.data;
    const result = await getAuthGateway().register({ name, email, password }, { clientIp: await visitorIp() });
    if (!result.ok) return { ok: false, error: result.error };
    await startSession(result.session.token);
    return { ok: true, data: result.session.user };
  });
}

async function startSession(token: string): Promise<void> {
  const store = await cookies();
  await revokePreviousSession(store.get(SESSION_COOKIE)?.value, token, { clientIp: await visitorIp() });
  store.set(SESSION_COOKIE, token, sessionCookieOptions());
}

/** Ends the session: revoked at the API, and the cookie cleared even when that fails (an outage mustn't keep anyone in). */
export async function logOut(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    try {
      await getAuthGateway().logout(token, { clientIp: await visitorIp() });
    } catch (error) {
      logError("Revoking the session failed", error);
    }
  }
  store.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
}

const startSchema = z.object({
  provider: z.string().min(1).max(64),
  next: z.string().max(2048).optional(),
  email: z.email("Enter a valid email address").max(254).optional(),
  link: z.boolean().optional(),
});

/**
 * Starts Google, GitHub or SSO (`provider: "sso"` with a work email) and answers the provider's address, where the caller
 * sends the browser. The backend keeps the flow's secrets; the browser keeps its id in the httpOnly flow cookie (OAuth spec
 * section 2). `link` connects a provider to the signed-in account instead.
 */
export async function startOAuth(input: z.input<typeof startSchema>): Promise<ActionResult<string>> {
  return act("Starting an external sign-in", async () => {
    const parsed = startSchema.safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    const { provider, email, link = false } = parsed.data;
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    if (link && !token) return LOGGED_OUT;
    const result = await getAuthGateway().startExternal(
      { provider, email, link },
      { clientIp: await visitorIp(), token: link ? token : undefined },
    );
    if (!result.ok) return { ok: false, error: result.error };
    const flow = link
      ? { id: result.flowId, next: ACCOUNT_SECURITY_PATH, intent: "link" as const }
      : { id: result.flowId, next: safeNextPath(parsed.data.next), intent: "login" as const };
    store.set(OAUTH_FLOW_COOKIE, encodeFlow(flow), flowCookieOptions());
    return { ok: true, data: result.authorizationUrl };
  });
}

/** Disconnects a provider on Login & security, which shows the change; the backend refuses to remove the last way in. */
export async function disconnectProvider(provider: string): Promise<ActionResult> {
  return act("Disconnecting a provider", async () => {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    if (!token) return LOGGED_OUT;
    if (!isSafeId(provider)) return { ok: false, error: "That sign-in option isn't connected" };
    const failure = await getAuthGateway().disconnect(token, provider, { clientIp: await visitorIp() });
    if (failure) return { ok: false, error: failure.error };
    refresh();
    return { ok: true, data: null };
  });
}
