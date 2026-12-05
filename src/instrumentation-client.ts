// Browser Sentry, loaded off the critical path: the SDK (~35 KB gzip) is fetched once the page is idle instead of
// being parsed before hydration. Errors thrown in the first idle-wait are not reported; the server SDK still is.
// No session replay or logs: free plan quota and privacy.
type SentryModule = typeof import("@sentry/nextjs");
let sentry: SentryModule | null = null;

async function load() {
  const [S, { sentryOptions }] = await Promise.all([import("@sentry/nextjs"), import("@/lib/sentry-scrub")]);
  S.init({ dsn: process.env.NEXT_PUBLIC_SENTRY_DSN, enabled: process.env.NODE_ENV === "production", tunnel: true, ...sentryOptions });
  sentry = S;
}

if (typeof window !== "undefined") {
  const start = () => void load().catch(() => {});
  if ("requestIdleCallback" in window) window.requestIdleCallback(start, { timeout: 5_000 });
  else setTimeout(start, 3_000);
}

export const onRouterTransitionStart: SentryModule["captureRouterTransitionStart"] = (...args) =>
  sentry?.captureRouterTransitionStart(...args);
