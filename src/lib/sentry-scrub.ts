// Type-only import (erased at build): this file has no SDK dependency, so the Next.js runtimes (client, server, edge),
// the dating Fastify service and the worker scripts all share the same scrubber and options.
import type { Breadcrumb, ErrorEvent, NodeOptions } from "@sentry/node";

type TransactionEvent = Parameters<NonNullable<NodeOptions["beforeSendTransaction"]>>[0];

// Shared Sentry options for every runtime. Free Developer plan: keep tracing at 5% and send no PII
// (no emails, tokens, message bodies or exact locations).
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Bearer/JWT/API-key style tokens, Stripe/Slack/Resend keys, 6-digit sign-in codes in "code=" params.
const TOKEN =
  /\b(?:Bearer\s+[A-Za-z0-9._~+/-]+=*|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|(?:sk|pk|rk|whsec)_(?:live|test)_[A-Za-z0-9]+|xox[abposr]-[A-Za-z0-9-]+|re_[A-Za-z0-9_]{16,}|rnd_[A-Za-z0-9]{16,})\b/g;
const SECRET_PARAM = /([?&](?:token|code|key|secret|password|signature|sig|email)=)[^&#\s]*/gi;
const SECRET_KEY = /pass|secret|token|auth|cookie|session|key|email|code|signature/i;
// User content and exact location: chat/message bodies, bios, coordinates, addresses.
const CONTENT_KEY = /^(?:body|content|text|bio|caption|lat|lng|lon|latitude|longitude|coords?|coordinates|geo|location|address|ip_address|ip)$/i;
// Decimal coordinate pairs ("60.16985, 24.93838") or a lat/lng with 4+ decimals.
const COORDS = /-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}|\b(lat(?:itude)?|lng|lon(?:gitude)?)([=:]\s*)-?\d{1,3}\.\d+/gi;

export function scrubString(s: string): string {
  return s
    .replace(EMAIL, "[email]")
    .replace(COORDS, (m, k?: string, sep?: string) => (k ? k + sep + "[geo]" : "[geo]")).replace(TOKEN, "[token]").replace(SECRET_PARAM, "$1[filtered]");
}

function scrub(value: unknown, depth = 0): unknown {
  if (depth > 8) return "[depth]";
  if (typeof value === "string") return scrubString(value);
  if (Array.isArray(value)) return value.map((v) => scrub(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = SECRET_KEY.test(k) || CONTENT_KEY.test(k) ? "[filtered]" : scrub(v, depth + 1);
    return out;
  }
  return value;
}

export function beforeSend(event: ErrorEvent): ErrorEvent | null {
  delete event.user;
  if (event.server_name) delete event.server_name;
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;
    if (event.request.headers) event.request.headers = scrub(event.request.headers) as Record<string, string>;
    if (event.request.url) event.request.url = scrubString(event.request.url);
    if (typeof event.request.query_string === "string") event.request.query_string = scrubString(event.request.query_string);
  }
  if (event.message) event.message = scrubString(event.message);
  for (const ex of event.exception?.values ?? []) if (ex.value) ex.value = scrubString(ex.value);
  if (event.extra) event.extra = scrub(event.extra) as Record<string, unknown>;
  if (event.contexts) event.contexts = scrub(event.contexts) as typeof event.contexts;
  for (const b of event.breadcrumbs ?? []) {
    if (b.message) b.message = scrubString(b.message);
    if (b.data) b.data = scrub(b.data) as Record<string, unknown>;
  }
  return event;
}

/** Release = git SHA: GIT_SHA (Docker build arg, also ENV at build and runtime), RENDER_GIT_COMMIT as fallback.
 * In the browser only the build-time inlined NEXT_PUBLIC_SENTRY_RELEASE exists (next.config.ts). */
export function sentryRelease(): string | undefined {
  return process.env.NEXT_PUBLIC_SENTRY_RELEASE || process.env.GIT_SHA || process.env.RENDER_GIT_COMMIT || undefined;
}

export const sentryOptions = {
  release: sentryRelease(),
  environment: process.env.NODE_ENV === "production" ? "production" : "development",
  tracesSampleRate: 0.05,
  sendDefaultPii: false,
  beforeSend,
  beforeSendTransaction: (event: TransactionEvent): TransactionEvent => {
    if (event.request?.url) event.request.url = scrubString(event.request.url);
    return event;
  },
  beforeBreadcrumb: (crumb: Breadcrumb): Breadcrumb => {
    if (crumb.message) crumb.message = scrubString(crumb.message);
    if (crumb.data) crumb.data = scrub(crumb.data) as Record<string, unknown>;
    return crumb;
  },
};
