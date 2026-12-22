import "server-only";

/** The assistant is on once its service's address (ASSISTANT_HTTP) is set. */
export function assistantEnabled(): boolean {
  return Boolean(process.env.ASSISTANT_HTTP);
}
