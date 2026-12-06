// Sentry for the dating Fastify service (same project/DSN as the Next.js app, tagged service=dating). Enabled only
// when NODE_ENV=production and a DSN is set. The shared scrubber (src/lib/sentry-scrub.ts) drops users, cookies,
// request bodies, emails, tokens, message/bio text and coordinates before anything is sent. The default
// integrations capture uncaught exceptions and unhandled rejections; app.ts reports 5xx from its error handler.
import * as Sentry from "@sentry/node";
import { sentryOptions } from "../../../../src/lib/sentry-scrub.ts";

const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;
export const sentryEnabled = process.env.NODE_ENV === "production" && Boolean(dsn);

export function initSentry() {
  if (!sentryEnabled) return;
  Sentry.init({ dsn, ...sentryOptions, initialScope: { tags: { service: "dating" } } });
}

/** 5xx from the Fastify error handler: route pattern and method only (never the raw URL, params or body). */
export function captureRequestError(error: unknown, req: { method: string; routeOptions?: { url?: string } }) {
  if (!sentryEnabled) return;
  Sentry.withScope((scope) => {
    scope.setTag("http.method", req.method);
    scope.setTag("route", req.routeOptions?.url || "unknown");
    Sentry.captureException(error);
  });
}

export const captureException = (error: unknown, tags: Record<string, string> = {}) => {
  if (sentryEnabled) Sentry.captureException(error, { tags });
};
export const flushSentry = (ms = 2000) => (sentryEnabled ? Sentry.flush(ms) : Promise.resolve(true));
