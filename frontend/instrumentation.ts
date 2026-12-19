import type { Instrumentation } from "next";
import { recordError } from "@/lib/observability/log";

/**
 * Next's spans and our error logs go to the Aspire dashboard, which sets the OTEL_* variables the SDK configures
 * itself from. Without them (npm run dev on its own, the tests) nothing is collected.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
    const { NodeSDK } = await import("@opentelemetry/sdk-node");
    new NodeSDK().start();
  }
}

/** A page that failed to render. Next prints it; this puts it in the dashboard, with the digest its error page shows. */
export const onRequestError: Instrumentation.onRequestError = (error, request) => {
  const digest = typeof error === "object" && error !== null && "digest" in error ? ` (error code ${error.digest})` : "";
  recordError(`${request.method} ${request.path.split("?")[0]} failed${digest}`, error);
};
