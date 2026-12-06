// Error boundaries report through the lazy browser SDK in src/instrumentation-client.ts instead of importing
// @sentry/nextjs themselves (a static import would put the ~35 KB SDK back into every page's bundle). The loader
// listens for this event, loads the SDK if needed and calls Sentry.captureException(error).
export const SENTRY_CAPTURE_EVENT = "mdp:sentry-capture";

export function captureClientError(error: unknown) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(SENTRY_CAPTURE_EVENT, { detail: error }));
}
