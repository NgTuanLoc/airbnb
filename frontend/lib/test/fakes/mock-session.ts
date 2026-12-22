import { z } from "zod";
import type { User } from "@/lib/types";

const userSchema = z.object({ id: z.string().min(1), name: z.string().min(1), email: z.email() });

/** The fake gateway's user for an email: the same email always maps to the same id, whatever its case or spacing. */
export function userFromCredentials(email: string, name?: string): User {
  const normalized = email.trim().toLowerCase();
  return { id: `u-${normalized}`, name: name?.trim() || normalized.split("@")[0], email: normalized };
}

// The fake gateway's token: the user itself, unsigned (tests only).
export function encodeSession(user: User): string {
  return Buffer.from(JSON.stringify(user), "utf8").toString("base64url");
}

/** The user in a session cookie value; anything unreadable is simply "logged out". */
export function decodeSession(value: string | undefined): User | null {
  if (!value) return null;
  try {
    const parsed = userSchema.safeParse(JSON.parse(Buffer.from(value, "base64url").toString("utf8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
