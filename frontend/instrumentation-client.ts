import { reportError } from "@/lib/observability/report-error";

// Errors no error page shows: in event handlers, timers and promises. (Render errors are reported by app/error.tsx.)
window.addEventListener("error", (event) => reportError(event.error ?? event.message));
window.addEventListener("unhandledrejection", (event) => reportError(event.reason));
