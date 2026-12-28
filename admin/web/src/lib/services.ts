import type { UseQueryResult } from "@tanstack/react-query";
import type { StatusKind } from "../components/StatusIcon";
import type { ServiceStatusDto } from "../api/generated/console";

const LOOKS: Record<string, { word: string; kind: StatusKind }> = {
  healthy: { word: "Up", kind: "ok" },
  unhealthy: { word: "Unhealthy", kind: "warn" },
  down: { word: "Down", kind: "bad" },
};

// A service's word and mark; a status the console doesn't know is down.
export const lookOf = (status: string) => LOOKS[status] ?? LOOKS.down;

// What the lights add up to, in words ("all up", "1 unhealthy, 2 down"), and the worst of them.
export function summarize({ data, isError }: Pick<UseQueryResult<ServiceStatusDto[]>, "data" | "isError">): {
  text: string;
  worst?: "warn" | "bad";
} {
  if (isError) return { text: "couldn't check", worst: "warn" };
  if (!data) return { text: "checking" };
  const unhealthy = data.filter(({ status }) => lookOf(status).kind === "warn").length;
  const down = data.filter(({ status }) => lookOf(status).kind === "bad").length;
  const parts = [unhealthy > 0 && `${unhealthy} unhealthy`, down > 0 && `${down} down`].filter(Boolean);
  if (parts.length === 0) return { text: "all up" };
  return { text: parts.join(", "), worst: down > 0 ? "bad" : "warn" };
}
