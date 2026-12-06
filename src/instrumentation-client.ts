// Browser Sentry, loaded off the critical path: the SDK (~35 KB gzip) is fetched once the page is idle instead of
// being parsed before hydration. Errors before it loads are buffered and sent once it is up.
// No session replay or logs: free plan quota and privacy.
import { SENTRY_CAPTURE_EVENT } from "@/lib/sentry-client";

type SentryModule = typeof import("@sentry/nextjs");
let sentry: SentryModule | null = null;

async function load() {
  const [S, { sentryOptions }] = await Promise.all([import("@sentry/nextjs"), import("@/lib/sentry-scrub")]);
  S.init({ dsn: process.env.NEXT_PUBLIC_SENTRY_DSN, enabled: process.env.NODE_ENV === "production", tunnel: true, ...sentryOptions });
  sentry = S;
}

if (typeof window !== "undefined") {
  // Load on the first error (it is then captured once the SDK is up) or 10 s after load, whichever comes first, so the
  // SDK never competes with first paint, hydration or the first interactions.
  let started = false;
  const pending: unknown[] = [];
  const start = () => {
    if (started) return;
    started = true;
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
    void load()
      .then(() => pending.splice(0).forEach((e) => sentry?.captureException(e)))
      .catch(() => {});
  };
  const onError = (e: ErrorEvent) => {
    pending.push(e.error ?? e.message);
    start();
  };
  const onRejection = (e: PromiseRejectionEvent) => {
    pending.push(e.reason);
    start();
  };
  // Error boundaries (app/error.tsx, app/global-error.tsx) report via lib/sentry-client.ts (CODE-016): captured now
  // if the SDK is up, else buffered and the SDK is loaded.
  window.addEventListener(SENTRY_CAPTURE_EVENT, (e) => {
    const err = (e as CustomEvent).detail;
    if (sentry) sentry.captureException(err);
    else {
      pending.push(err);
      if (started) return;
      start();
    }
  });
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  const later = () => setTimeout(start, 10_000);
  if (document.readyState === "complete") later();
  else window.addEventListener("load", later, { once: true });
}

export const onRouterTransitionStart: SentryModule["captureRouterTransitionStart"] = (...args) =>
  sentry?.captureRouterTransitionStart(...args);
