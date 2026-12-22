import type { AuthGateway } from "@/lib/auth/gateway";
import { mockAuthGateway } from "./mock-gateway";

/** Stands in for @/lib/auth/gateway in every unit test (vitest.setup.ts): accounts in memory. */
export function getAuthGateway(): AuthGateway {
  return mockAuthGateway;
}
