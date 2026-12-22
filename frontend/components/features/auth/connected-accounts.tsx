"use client";

import { startTransition, useActionState } from "react";
import { Button } from "@/components/design-system";
import { disconnectProvider, startOAuth } from "@/lib/auth/actions";
import type { Connection } from "@/lib/auth/gateway";
import { navigateTo } from "@/lib/navigation";
import { ProviderIcon } from "./provider-icon";

interface Change {
  provider: string;
  connect: boolean;
}

interface ConnectedAccountsProps {
  connections: Connection[];
  hasPassword: boolean;
}

/** Login & security's provider rows: Connect sends the browser to the provider, Disconnect refreshes the page (its action). */
export function ConnectedAccounts({ connections, hasPassword }: Readonly<ConnectedAccountsProps>) {
  const [error, change, pending] = useActionState(async (_: string | null, { provider, connect }: Change) => {
    if (!connect) {
      const result = await disconnectProvider(provider);
      return result.ok ? null : result.error;
    }
    const result = await startOAuth({ provider, link: true });
    if (!result.ok) return result.error;
    navigateTo(result.data);
    return null;
  }, null);
  const connectedCount = connections.filter((c) => c.email).length;
  const run = (provider: string, connect: boolean) => startTransition(() => change({ provider, connect }));

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y divide-hairline rounded-md border border-hairline">
        {connections.map((connection) => {
          // Without a password, the only connected provider is the only way in.
          const isLastWayIn = !hasPassword && connectedCount === 1 && Boolean(connection.email);
          return (
            <li key={connection.provider} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-3">
                <ProviderIcon provider={connection.provider} />
                <div className="flex flex-col">
                  <span className="text-title-sm text-ink">{connection.kind === "sso" ? `${connection.name} (SSO)` : connection.name}</span>
                  <span className="text-body-sm text-muted">{connection.email ? `Connected as ${connection.email}` : "Not connected"}</span>
                  {isLastWayIn && <span className="text-body-sm text-muted">Connect another account before disconnecting this one.</span>}
                </div>
              </div>
              {connection.email ? (
                <Button
                  variant="secondary"
                  onClick={() => run(connection.provider, false)}
                  disabled={pending || isLastWayIn}
                  aria-label={`Disconnect ${connection.name}`}
                >
                  Disconnect
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => run(connection.provider, true)}
                  disabled={pending}
                  aria-label={`Connect ${connection.name}`}
                >
                  Connect
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="text-body-sm text-error">
          {error}
        </p>
      )}
    </div>
  );
}
