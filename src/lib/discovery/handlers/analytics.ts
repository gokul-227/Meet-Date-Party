// Product analytics from the browser (docs/analytics/EVENTS.md): interaction events only. State changes are
// recorded by the server where they happen, so they cannot be posted here (422).
// POST /api/analytics/visit: signed out allowed (landing_viewed, signup_started), no person, rate limited per IP hash.
// POST /api/analytics/events: a signed-in member's interaction (feature opened, onboarding step).
// GET  /api/analytics/growth: founder Growth figures, staff with platform.read.
// A request with DNT: 1 or Sec-GPC: 1, or one sent from the staff console host, is answered 202 and nothing is stored.
import { z } from "zod";
import { HttpError, hash, rateLimit } from "@/lib/security";
import { clientIp } from "@/lib/login-code";
import { requirePermission } from "@/lib/admin/permissions";
import { ANONYMOUS_EVENTS, CLIENT_EVENTS, type ClientEvent } from "@/lib/analytics/taxonomy";
import { optedOut, recordEvent } from "@/lib/analytics/server";
import { growth } from "@/lib/analytics/growth";
import { DEFAULT_ADMIN_HOST, hostOnly } from "../admin-host";
import { body, ok, signedIn, type Handler } from "../http";

const input = z.object({
  name: z.string().max(40),
  props: z.record(z.string().max(40), z.union([z.string().max(80), z.number(), z.boolean()])).default({}),
});

export const analyticsHandler: Handler = async (ctx) => {
  if (ctx.path[0] !== "analytics") return null;
  if (ctx.method === "GET" && ctx.route === "analytics/growth") {
    requirePermission(signedIn(ctx), "platform.read");
    return ok(await growth());
  }
  if (ctx.method !== "POST" || (ctx.route !== "analytics/visit" && ctx.route !== "analytics/events")) return null;
  // The console host shows paths such as / and /users that look like public pages: staff visits are not counted.
  const host = ctx.req.headers.get("x-forwarded-host") || ctx.req.headers.get("host");
  if (hostOnly(host) === hostOnly(process.env.ADMIN_HOST || DEFAULT_ADMIN_HOST)) return ok({ ok: true }, 202);
  const anonymous = ctx.route === "analytics/visit";
  const user = anonymous ? null : signedIn(ctx);
  if (anonymous) {
    try {
      await rateLimit(`analytics-visit:${hash(clientIp(ctx.req)).slice(0, 24)}`, 120, 600);
    } catch (e) {
      if (e instanceof HttpError && e.status === 429) return ok({ ok: true }, 202);
      throw e;
    }
  }
  const v = await body(ctx.req, input);
  const allowed: readonly string[] = anonymous ? ANONYMOUS_EVENTS : CLIENT_EVENTS;
  if (!allowed.includes(v.name)) throw new HttpError(422, "This event is not accepted from a browser.");
  if (!optedOut(ctx.req)) await recordEvent(v.name as ClientEvent, { userId: user?.id ?? null, props: v.props, req: ctx.req });
  return ok({ ok: true }, 202);
};
