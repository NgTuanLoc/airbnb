import "server-only";

/** Live announcements are on once the notification service's address (NOTIFICATIONS_HTTP) is set. */
export function broadcastsEnabled(): boolean {
  return Boolean(process.env.NOTIFICATIONS_HTTP);
}
