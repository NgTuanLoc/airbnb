import { logs, SeverityNumber, type Attributes } from "@opentelemetry/api";

/** Logs a server-side error: on the console, and in the Aspire dashboard's Structured logs with its request's trace. */
export function logError(message: string, ...error: [error?: unknown]): void {
  console.error(message, ...error);
  recordError(message, ...error);
}

/** The dashboard half of logError, for errors Next prints itself. Goes nowhere when instrumentation.ts started no SDK. */
export function recordError(message: string, error?: unknown): void {
  logs.getLogger("airbnb-frontend").emit({
    severityNumber: SeverityNumber.ERROR,
    severityText: "ERROR",
    body: message,
    attributes: exceptionAttributes(error),
  });
}

function exceptionAttributes(error: unknown): Attributes {
  if (error === undefined) return {};
  if (typeof error !== "object" || error === null) return { "exception.message": String(error) }; // NOSONAR: a primitive, never an object
  const { name, message, stack } = error as Partial<Error>;
  return {
    ...(name && { "exception.type": name }),
    "exception.message": message ?? String(error), // NOSONAR: only a label; the console prints the object itself
    ...(stack && { "exception.stacktrace": stack }),
  };
}
