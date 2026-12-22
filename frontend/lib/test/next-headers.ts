import type { User } from "@/lib/types";
import { encodeSession, userFromCredentials } from "./fakes/mock-session";

// next/headers for a Server Action test: `vi.mock("next/headers", () => import("@/lib/test/next-headers"))`. It imports
// nothing that imports next/headers (lib/auth/session does), or the mock would wait for itself.

// SESSION_COOKIE in lib/auth/session.
const SESSION_COOKIE = "session";

/** The browser's cookies; a test clears them first. */
export const cookieJar = new Map<string, string>();

/** Signs a guest in (the fake gateway's session); a fresh random email unless one is given. */
export function signIn(email = `guest-${crypto.randomUUID()}@example.com`): User {
  const user = userFromCredentials(email);
  cookieJar.set(SESSION_COOKIE, encodeSession(user));
  return user;
}

export function headers(): Promise<Headers> {
  return Promise.resolve(new Headers());
}

export function cookies() {
  return Promise.resolve({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) ?? "" } : undefined),
    set: (name: string, value: string) => void cookieJar.set(name, value),
  });
}
