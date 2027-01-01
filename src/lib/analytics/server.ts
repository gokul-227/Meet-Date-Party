// Server-side product analytics (docs/analytics/EVENTS.md). State changes are recorded here, where they
// happen, so ad blockers do not skew funnels and no browser can post them. Every call is best effort:
// recording and forwarding never throw and never hold a request longer than the database insert.
//
// PostHog EU: off unless POSTHOG_PRODUCT_EVENTS=on AND POSTHOG_KEY is set (the key alone only feeds the older
// conversion counter, so adding this feature to a server that already has a key sends nothing new). Server-side only, fire-and-forget with a short timeout, GeoIP off,
// no cookies, no replay. The person id is an HMAC of the user id keyed with ANALYTICS_ID_SALT; without the
// salt, or for events without a person, no person profile is made and the id is random. A request that
// carries DNT: 1 or Sec-GPC: 1 sends nothing to PostHog.
import { AsyncLocalStorage } from "node:async_hooks";
import { createHmac, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { hash, rateLimit } from "@/lib/security";
import { clientIp } from "@/lib/login-code";
import { paymentMode } from "../../../modules/dating/src/server/launch";
import {
  ATTRIBUTION_HEADER,
  EVENT_NAMES,
  ONCE_EVENTS,
  allowedProperties,
  parseAttribution,
  type EventName,
  type Props,
} from "./taxonomy";

type Opts = { userId?: string | null; props?: Record<string, unknown>; req?: Request | null };

// The API route runs each request inside this scope, so code deep in a handler honours that request's DNT/GPC.
const scope = new AsyncLocalStorage<Request>();
export function withAnalyticsRequest<T>(req: Request, fn: () => Promise<T>): Promise<T> {
  return scope.run(req, fn);
}

export function optedOut(req: Request | null | undefined = scope.getStore()): boolean {
  if (!req) return false;
  return req.headers.get("dnt")?.trim() === "1" || req.headers.get("sec-gpc")?.trim() === "1";
}

export function attributionFrom(req: Request | null | undefined = scope.getStore()): Record<string, string> {
  if (!req || optedOut(req)) return {};
  return parseAttribution(req.headers.get(ATTRIBUTION_HEADER));
}

export function opaqueId(userId: string | null | undefined): string | null {
  const salt = process.env.ANALYTICS_ID_SALT?.trim();
  if (!userId || !salt) return null;
  return createHmac("sha256", salt).update(`user:${userId}`).digest("hex").slice(0, 32);
}

/**
 * Signed-out events are capped per visitor (a hash of the address, never the address): past the budget the
 * request still succeeds and simply is not counted. Never throws.
 */
export async function visitorQuota(req: Request, bucket: string, max = 120, windowSeconds = 600): Promise<boolean> {
  try {
    await rateLimit(`analytics-${bucket}:${hash(clientIp(req)).slice(0, 24)}`, max, windowSeconds);
    return true;
  } catch {
    return false;
  }
}

const pending = new Set<Promise<unknown>>();

/** For tests: wait until queued PostHog sends have settled. */
export async function flushForwarding() {
  await Promise.allSettled([...pending]);
}

export function forward(name: EventName, userId: string | null | undefined, props: Props, req?: Request | null) {
  const key = process.env.POSTHOG_KEY?.trim();
  if (!key || process.env.POSTHOG_PRODUCT_EVENTS?.trim() !== "on" || optedOut(req ?? scope.getStore())) return;
  const person = opaqueId(userId);
  const host = (process.env.POSTHOG_HOST?.trim() || "https://eu.i.posthog.com").replace(/\/$/, "");
  const sent = fetch(`${host}/capture/`, {
    method: "POST", redirect: "error", credentials: "omit",
    signal: AbortSignal.timeout(Number(process.env.POSTHOG_TIMEOUT_MS) || 1500),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: key, event: name, timestamp: new Date().toISOString(),
      properties: { ...props, distinct_id: person ?? randomUUID(), $process_person_profile: person !== null, $geoip_disable: true },
    }),
  }).catch(() => undefined);
  pending.add(sent);
  void sent.finally(() => pending.delete(sent));
}

/** Records a state-change event. Never throws. */
export async function recordEvent(name: EventName, opts: Opts = {}): Promise<void> {
  if (!EVENT_NAMES.includes(name)) throw new Error(`unknown product event ${name}`);
  const props = allowedProperties(name, opts.props);
  try {
    await db.productEvent.create({ data: { name, userId: opts.userId ?? null, props: props as Prisma.InputJsonObject } });
  } catch (e) {
    console.error("product event not recorded", name, (e as Error).name);
    return;
  }
  forward(name, opts.userId, props, opts.req);
}

/**
 * email_verified, onboarding_completed, first_value_reached: once per person. returning_session: once per
 * UTC day and never on the sign-up day. Check and insert run under a per-person advisory lock, so parallel
 * requests record one. Returns whether the event was recorded now. Never throws.
 */
export async function recordOnce(name: (typeof ONCE_EVENTS)[number], userId: string | null | undefined, opts: Omit<Opts, "userId"> = {}): Promise<boolean> {
  if (!userId) return false;
  const props = allowedProperties(name, opts.props);
  let recorded = false;
  try {
    recorded = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`product-event:${name}:${userId}`}, 0))`;
      const since = new Date();
      since.setUTCHours(0, 0, 0, 0);
      if (name === "returning_session") {
        const user = await tx.user.findUnique({ where: { id: userId }, select: { createdAt: true } });
        if (!user || user.createdAt >= since) return false;
      }
      const exists = await tx.productEvent.findFirst({
        where: { userId, name, ...(name === "returning_session" ? { createdAt: { gte: since } } : {}) },
        select: { id: true },
      });
      if (exists) return false;
      await tx.productEvent.create({ data: { name, userId, props: props as Prisma.InputJsonObject } });
      return true;
    });
  } catch (e) {
    console.error("product event not recorded", name, (e as Error).name);
    return false;
  }
  if (recorded) forward(name, userId, props, opts.req);
  return recorded;
}

/** Billing is off in production; subscription events can only happen where payments can (the sandbox). */
export function billingOn(): boolean {
  return paymentMode() === "sandbox";
}

export async function recordSubscription(
  name: "subscription_started" | "subscription_converted" | "subscription_cancelled",
  userId: string,
  plan: "creator" | "tier",
): Promise<void> {
  if (!billingOn()) return;
  await recordEvent(name, { userId, props: { plan } });
}
