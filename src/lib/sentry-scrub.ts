import type { Breadcrumb, ErrorEvent, NodeOptions } from "@sentry/nextjs";

type TransactionEvent = Parameters<NonNullable<NodeOptions["beforeSendTransaction"]>>[0];

// Shared Sentry options for client, server and edge. Free Developer plan: keep tracing at 5% and send no PII.
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Bearer/JWT/API-key style tokens, Stripe/Slack/Resend keys, 6-digit sign-in codes in "code=" params.
const TOKEN =
  /\b(?:Bearer\s+[A-Za-z0-9._~+/-]+=*|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|(?:sk|pk|rk|whsec)_(?:live|test)_[A-Za-z0-9]+|xox[abposr]-[A-Za-z0-9-]+|re_[A-Za-z0-9_]{16,}|rnd_[A-Za-z0-9]{16,})\b/g;
const SECRET_PARAM = /([?&](?:token|code|key|secret|password|signature|sig|email)=)[^&#\s]*/gi;
const SECRET_KEY = /pass|secret|token|auth|cookie|session|key|email|code|signature/i;

export function scrubString(s: string): string {
  return s.replace(EMAIL, "[email]").replace(TOKEN, "[token]").replace(SECRET_PARAM, "$1[filtered]");
}

function scrub(value: unknown, depth = 0): unknown {
  if (depth > 8) return "[depth]";
  if (typeof value === "string") return scrubString(value);
  if (Array.isArray(value)) return value.map((v) => scrub(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = SECRET_KEY.test(k) ? "[filtered]" : scrub(v, depth + 1);
    return out;
  }
  return value;
}

export function beforeSend(event: ErrorEvent): ErrorEvent | null {
  delete event.user;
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

export const sentryOptions = {
  release: process.env.NEXT_PUBLIC_SENTRY_RELEASE || process.env.RENDER_GIT_COMMIT || undefined,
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
