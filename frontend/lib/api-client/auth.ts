import type { User } from "@/lib/types";
import { callApi } from "./request";
import { userSchema } from "./schemas";

export const SESSION_QUERY_KEY = ["session"] as const;

export function fetchSession(): Promise<User | null> {
  return callApi("/api/auth/session", userSchema.nullable());
}
