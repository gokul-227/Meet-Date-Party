// Sign-up gate telemetry. POST /api/gate-events is the one mutating route that accepts anonymous callers on
// purpose: it records funnel counts (no personal data) and is origin-checked and rate limited per IP hash.
// GET /api/gate-events/stats?days=N is admin only and feeds the console Analytics screen.
import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError, hash, rateLimit } from "@/lib/security";
import { clientIp } from "@/lib/login-code";
import { GATE_ACTIONS } from "@/lib/auth-gate/intent";
import { captureConversion, cohorts, countHome } from "../conversion";
import { requirePermission } from "@/lib/admin/permissions";
import { recordOnce } from "@/lib/analytics/server";
import { daysBucket } from "@/lib/analytics/taxonomy";
import { signedIn, body, ok, qInt, type Handler } from "../http";

const input = z.object({
  type: z.enum(["shown", "started", "completed", "prompt_shown", "prompt_clicked"]),
  action: z.enum([...GATE_ACTIONS, "prompt"] as [string, ...string[]]),
  path: z.string().max(200).default(""),
  method: z.enum(["", "google", "microsoft", "email", "bar", "banner", "slide"]).default(""),
});

/** Crawlers, link previews, headless browsers and monitors: their page loads are not visitors seeing the gate. */
const BOT_UA = /bot\b|bot\/|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse|pingdom|uptime|monitor|curl\/|wget|python-|go-http|axios|node-fetch|phantomjs|selenium|puppeteer|playwright/i;
/** Prefetches and prerenders are not views; a missing user agent is not a browser. */
export function countableRequest(req: Request) {
  const h = req.headers;
  const ua = h.get("user-agent") ?? "";
  const purpose = `${h.get("sec-purpose") ?? ""} ${h.get("purpose") ?? ""} ${h.get("x-purpose") ?? ""} ${h.get("x-moz") ?? ""}`;
  return !!ua && !BOT_UA.test(ua) && !/prefetch|prerender|preview/i.test(purpose);
}

export type GateStats = {
  cohorts: Awaited<ReturnType<typeof cohorts>>;
  configured: boolean;
  days: number;
  totals: { shown: number; started: number; completed: number; promptShown: number; promptClicked: number };
  byAction: { action: string; shown: number; started: number; completed: number; conversion: number }[];
  byMethod: { method: string; count: number }[];
  perDay: { day: string; shown: number; completed: number }[];
};

export async function gateStats(days: number): Promise<GateStats> {
  const since = new Date(Date.now() - days * 86_400_000);
  const [grouped, methods, perDay] = await Promise.all([
    db.gateEvent.groupBy({ by: ["action", "type"], where: { createdAt: { gte: since } }, _count: true }),
    db.gateEvent.groupBy({ by: ["method"], where: { createdAt: { gte: since }, type: "started" }, _count: true }),
    db.$queryRaw<{ day: Date; shown: bigint; completed: bigint }[]>`SELECT date_trunc('day', "createdAt") AS day,
      COUNT(*) FILTER (WHERE type = 'shown')::bigint AS shown, COUNT(*) FILTER (WHERE type = 'completed')::bigint AS completed
      FROM "GateEvent" WHERE "createdAt" >= ${since} GROUP BY 1 ORDER BY 1`,
  ]);
  const actions = new Map<string, { shown: number; started: number; completed: number }>();
  const totals = { shown: 0, started: 0, completed: 0, promptShown: 0, promptClicked: 0 };
  for (const g of grouped) {
    if (g.type === "prompt_shown") totals.promptShown += g._count;
    else if (g.type === "prompt_clicked") totals.promptClicked += g._count;
    else if (g.type === "shown" || g.type === "started" || g.type === "completed") {
      totals[g.type] += g._count;
      const row = actions.get(g.action) ?? { shown: 0, started: 0, completed: 0 };
      row[g.type] += g._count;
      actions.set(g.action, row);
    }
  }
  return {
    cohorts: await cohorts(since),
    configured: Boolean(process.env.POSTHOG_KEY?.trim()),
    days,
    totals,
    byAction: [...actions.entries()]
      .map(([action, r]) => ({ action, ...r, conversion: r.shown ? Math.round((r.completed / r.shown) * 1000) / 10 : 0 }))
      .sort((a, b) => b.shown - a.shown),
    byMethod: methods.map((m) => ({ method: m.method || "unknown", count: m._count })).sort((a, b) => b.count - a.count),
    perDay: perDay.map((r) => ({ day: r.day.toISOString().slice(0, 10), shown: Number(r.shown), completed: Number(r.completed) })),
  };
}

export const gateHandler: Handler = async (ctx) => {
  if (ctx.path[0] !== "gate-events") return null;
  if (ctx.method === "POST" && ctx.route === "gate-events/home") {
    const member = signedIn(ctx);
    await countHome(member.id);
    // Returning sessions are recorded only for members who turned on return counts in Settings.
    const settings = await db.userSettings.findUnique({ where: { userId: member.id }, select: { measureReturns: true } });
    if (settings?.measureReturns) {
      const days = Math.floor((Date.now() - new Date(member.createdAt).getTime()) / 86_400_000);
      await recordOnce("returning_session", member.id, { props: { days_since_signup: daysBucket(Math.max(days, 1)) }, req: ctx.req });
    }
    return ok({ ok: true });
  }
  if (ctx.method === "GET" && ctx.path[1] === "stats" && ctx.path.length === 2) {
    requirePermission(signedIn(ctx), "platform.read");
    return ok(await gateStats(qInt(ctx, "days", 30, 1, 365)));
  }
  if (ctx.method === "POST" && ctx.path.length === 1) {
    // Over the limit (an office or campus behind one address) the count is skipped; a visitor's page never sees an error.
    try {
      await rateLimit(`gate-events:${hash(clientIp(ctx.req)).slice(0, 24)}`, 120, 600);
    } catch (e) {
      if (e instanceof HttpError && e.status === 429) return ok({ ok: true }, 202);
      throw e;
    }
    const v = await body(ctx.req, input);
    if (["dating", "message"].includes(v.action) || !countableRequest(ctx.req)) return ok({ ok: true }, 202);
    await db.gateEvent.create({ data: { type: v.type, action: v.action, path: "", method: v.method } });
    await captureConversion(v.type, v.action);
    return ok({ ok: true }, 202);
  }
  return null;
};
