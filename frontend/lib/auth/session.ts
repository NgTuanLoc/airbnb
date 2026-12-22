import { logError } from "@/lib/observability/log";
import type { User } from "@/lib/types";
import { clientIp } from "./client-ip";
import { getAuthGateway, type RequestContext } from "./gateway";

export const SESSION_COOKIE = "session";
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export const secureFlag = () => (process.env.NODE_ENV === "production" ? "; Secure" : "");

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}${secureFlag()}`;
}

/** The same cookie, for a Server Action's cookies().set. */
export function sessionCookieOptions() {
  return { path: "/", httpOnly: true, sameSite: "lax", maxAge: SESSION_MAX_AGE_SECONDS, secure: process.env.NODE_ENV === "production" } as const;
}

/** A cookie's value in a request's cookie header, if any. */
export function readCookie(request: Request, name: string): string | undefined {
  const entry = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return entry?.slice(name.length + 1) || undefined;
}

/** The session token in a request's cookie header, if any. */
export function cookieValue(request: Request): string | undefined {
  return readCookie(request, SESSION_COOKIE);
}

/** The session of a route handler's request; a backend outage reads as logged out (plan ruling). */
export async function sessionFromRequest(request: Request): Promise<User | null> {
  const token = cookieValue(request);
  return token ? userForToken(token, { clientIp: clientIp(request) }) : null;
}

/** The user for a session token through the auth gateway; null when unknown, expired or unreachable. */
export async function userForToken(token: string, context?: RequestContext): Promise<User | null> {
  try {
    return await getAuthGateway().me(token, context);
  } catch (error) {
    logError("Reading the session failed", error);
    return null;
  }
}

/** After a login or registration: revokes the session the browser still had, best-effort (never fails the login). */
export async function revokePreviousSession(oldToken: string | undefined, newToken: string, context?: RequestContext): Promise<void> {
  if (!oldToken || oldToken === newToken) return;
  try {
    await getAuthGateway().logout(oldToken, context);
  } catch (error) {
    logError("Revoking the previous session failed", error);
  }
}
