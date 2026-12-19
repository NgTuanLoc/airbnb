import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";
import { isSpanContextValid, trace, type SpanContext } from "@opentelemetry/api";

/** The response header naming a request's trace, as the .NET services name theirs. */
export const TRACE_HEADER = "x-trace-id";

const current = new AsyncLocalStorage<string>();

/** Next's span for what's running now: there is one when instrumentation.ts started OpenTelemetry. */
function activeSpan(): SpanContext | undefined {
  const span = trace.getActiveSpan()?.spanContext();
  return span && isSpanContextValid(span) ? span : undefined;
}

/**
 * Handles a request in a trace: its envelope names it, and its calls to the backend pass it on, so its id finds the
 * whole request in the Aspire dashboard's Traces. It's the trace of Next's own span, or a new one without OpenTelemetry.
 */
export function inNewTrace<T>(handle: (traceId: string) => T): T {
  const traceId = activeSpan()?.traceId ?? randomBytes(16).toString("hex");
  return current.run(traceId, () => handle(traceId));
}

/** The trace of the request being handled or the page being rendered, if any. */
export function currentTraceId(): string | undefined {
  return current.getStore() ?? activeSpan()?.traceId;
}

/** The W3C traceparent for a call to a backend service: the trace goes on there. Empty outside one. */
export function traceHeaders(): Record<string, string> {
  const span = activeSpan();
  if (span) return { traceparent: `00-${span.traceId}-${span.spanId}-0${span.traceFlags & 1}` };
  const traceId = current.getStore();
  return traceId ? { traceparent: `00-${traceId}-${randomBytes(8).toString("hex")}-01` } : {};
}
