// Admin console API: /api/console/<module>[/<id>[/<action>]] (registered in src/lib/discovery/dispatch.ts).
// requireStaff() runs before any routing or database access; every POST validates with zod and the service
// functions it calls write one AuditLog row. The same services back Slack /mdp.
import { z } from "zod";
import { type Ctx, type Handler, ok, body, idSchema, requireStaffVerified } from "@/lib/discovery/http";
import { audit, HttpError, rateLimit } from "@/lib/security";
import { clientIp } from "@/lib/login-code";
import { type Actor, requireStaff } from "./core";
import * as users from "./users";
import * as dash from "./dashboard";
import * as content from "./content";
import * as data from "./data";
import * as billing from "./billing";
import * as platform from "./platform";
import * as support from "./support";
import * as web from "./web-posts";
import { auditLog } from "./compliance";
import { moderationQueue } from "./queue";
import { STAFF_ROLES, STEP_UP, consolePermission, permissionsOf, requirePermission, staffTier } from "./permissions";
import { consumeCode, issueCode, revokeCode } from "@/lib/login-code";
import { sendLoginCode } from "@/lib/mail";
import { markStaffSessionVerified, STAFF_SESSION_HOURS } from "./staff-session";

// Step-up (SEC-007): dangerous actions need a fresh 6-digit code mailed to the acting admin. It reuses the login-code
// table under a separate key ("stepup:<email>"), so it never interferes with sign-in codes.
const stepKey = (email: string) => `stepup:${email}`;
export async function requireStepUp(ctx: Pick<Ctx, "req">, me: { email: string }) {
  if (process.env.ADMIN_STEP_UP === "off") return;
  const code = ctx.req.headers.get("x-step-up-code")?.trim();
  if (!code || !/^\d{6}$/.test(code)) throw new HttpError(428, "This action needs a confirmation code. Send a code to your email first.");
  await consumeCode(stepKey(me.email), code);
}

// Staff console sign-in (F054): confirms a code from console/users/step-up for the current session, for 12 hours.
async function verifyStaffSession(ctx: Ctx, me: { id: string; email: string }) {
  await rateLimit(`staffverify:${me.id}`, 10, 3600);
  const { code } = await body(ctx.req, z.object({ code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from your email.") }));
  await consumeCode(stepKey(me.email), code);
  const until = await markStaffSessionVerified();
  if (!until) throw new HttpError(401, "Please sign in to continue.");
  await audit(me.id, "staff.console.verified", me.id);
  return { ok: true, until: until.toISOString(), hours: STAFF_SESSION_HOURS };
}

const reason = z.object({ reason: z.string().trim().max(500).default("") });
const params = (ctx: Ctx) => Object.fromEntries(ctx.url.searchParams);
const num = (ctx: Ctx, k: string) => (ctx.url.searchParams.has(k) ? Number(ctx.url.searchParams.get(k)) || undefined : undefined);
const pg = (ctx: Ctx) => ({ page: num(ctx, "page"), take: num(ctx, "take") });
const str = (ctx: Ctx, k: string) => ctx.url.searchParams.get(k)?.slice(0, 100) || undefined;

export const CONSOLE_MODULES = ["me", "queue", "dashboard", "users", "staff", "creators", "blocks", "posts", "comments", "outings", "events", "communities", "web-feeds", "web-posts", "web-blocks", "jobs", "serpapi", "billing", "support", "flags", "announcements", "incidents", "integrations", "usage", "seo", "audit", "security"] as const;

async function get(ctx: Ctx, mod: string, id?: string): Promise<unknown> {
  switch (mod) {
    case "me": return { id: ctx.user?.id, tier: staffTier(ctx.user), permissions: permissionsOf(ctx.user) };
    case "queue": {
      const result = await moderationQueue({ status: str(ctx, "status"), source: str(ctx, "source"), take: num(ctx, "take") });
      if (result.cases.length) await audit(ctx.user!.id, "moderation.triage.read", "queue");
      return result;
    }
    case "dashboard": return id === "health" ? dash.health() : id === "charts" ? dash.charts() : dash.kpis();
    case "users": return id ? users.userDetail(idSchema.parse(id)) : users.listUsers(users.userFilter.parse(params(ctx)));
    case "staff": return users.staff();
    case "creators": return content.listCreators(content.listFilter.parse(params(ctx)));
    case "blocks": return content.listBlocks(content.listFilter.parse(params(ctx)));
    case "posts": return content.listPosts(content.listFilter.parse(params(ctx)));
    case "comments": return content.listComments(content.listFilter.parse(params(ctx)));
    case "outings": return content.listOutings(content.listFilter.parse(params(ctx)));
    case "communities": return content.listCommunities(content.listFilter.parse(params(ctx)));
    case "web-feeds": return web.listWebFeeds();
    case "web-posts": return web.listWebPostsAdmin(web.webListFilter.parse(params(ctx)));
    case "web-blocks": return web.listWebBlocks();
    case "jobs": return data.jobRuns({ ...pg(ctx), status: str(ctx, "status") });
    case "serpapi": return data.serpApiUsage();
    case "billing":
      if (id === "plans") return billing.plans();
      if (id === "subscriptions") return billing.subscriptions(billing.subFilter.parse(params(ctx)));
      if (id === "purchases") return billing.purchases({ ...pg(ctx), kind: str(ctx, "kind"), q: str(ctx, "q") });
      if (id === "charges") return billing.recentCharges();
      if (id === "revenue") return billing.revenue();
      return null;
    case "support": return support.listTickets(support.ticketFilter.parse(params(ctx)));
    case "flags": return { rows: await platform.listFlags() };
    case "announcements": return platform.announcements();
    case "incidents": return platform.listIncidents({ ...pg(ctx), status: str(ctx, "status") });
    case "integrations": return { rows: await platform.integrations() };
    case "usage": return { rows: await platform.usageReport() };
    case "seo": return platform.seo();
    case "audit": return auditLog({ ...pg(ctx), q: str(ctx, "q"), action: str(ctx, "action"), actor: str(ctx, "actor") });
    case "security": return auditLog({ ...pg(ctx), q: str(ctx, "q") }, true);
  }
  return null;
}

async function post(ctx: Ctx, me: Actor, mod: string, id?: string, action?: string): Promise<unknown> {
  const why = async () => (await body(ctx.req, reason)).reason;
  const need = () => idSchema.parse(id);
  switch (`${mod}:${action ?? id ?? ""}`) {
    case "users:suspend": return users.setSuspended(me, need(), true, await why());
    case "users:unsuspend": return users.setSuspended(me, need(), false, await why());
    case "users:signout": return users.signOutEverywhere(me, need(), await why());
    case "users:clear-profile": return users.clearProfile(me, need(), await why());
    case "users:dating-unlock": return users.liftDatingAgeLockFor(me, need(), await why());
    case "users:role": {
      const b = await body(ctx.req, reason.extend({ role: z.enum(["SUBSCRIBER", "CREATOR", "ADMIN"]), staffRole: z.enum(STAFF_ROLES).optional() }));
      // Only an OWNER may grant, change or remove staff access (SEC-007).
      if (b.staffRole || (await users.touchesStaff(need(), b.role))) {
        requirePermission(ctx.user, "staff.manage");
        await requireStepUp(ctx, ctx.user!);
      }
      return users.setRole(me, need(), b.role, b.reason, "console", b.staffRole ?? null);
    }
    case "users:reveal": return users.revealEmail(me, need());
    case "users:export": return users.exportUsers(me, users.userFilter.parse(await body(ctx.req, z.record(z.string(), z.string()))));
    case "users:bulk": return users.bulk(me, await body(ctx.req, users.bulkInput));
    case "users:step-up": {
      const u = ctx.user!;
      await rateLimit(`stepup:${u.id}`, 5, 3600);
      const { code, resendIn } = await issueCode(stepKey(u.email));
      if (code) {
        try {
          await sendLoginCode(u.email, code, 10);
        } catch (error) {
          await revokeCode(stepKey(u.email), code);
          throw error;
        }
      }
      return { ok: true, resendIn };
    }
    case "support:reveal": return support.revealTicket(me, need());
    case "users:delete": {
      const b = await body(ctx.req, reason.extend({ confirm: z.string() }));
      if (b.confirm !== "DELETE") throw new HttpError(400, "Type DELETE to confirm.");
      return users.deleteUser(me, need(), b.reason);
    }
    case "users:revoke-subscription": {
      const b = await body(ctx.req, reason.extend({ subscriptionId: idSchema }));
      return users.revokeSubscription(me, b.subscriptionId, b.reason);
    }
    case "creators:approve": return content.decideCreator(me, need(), true, await why());
    case "creators:reject": {
      const b = await body(ctx.req, z.object({ reason: z.string().trim().min(5, "Give the creator a reason.").max(500) }));
      return content.decideCreator(me, need(), false, b.reason);
    }
    case "blocks:remove": return content.removeBlock(me, need(), await why());
    case "posts:remove": return content.setPostRemoved(me, need(), true, await why());
    case "posts:restore": return content.setPostRemoved(me, need(), false, await why());
    case "comments:delete": return content.deleteComment(me, need(), await why());
    case "outings:cancel": return content.cancelOuting(me, need(), await why());
    case "events:delete": return content.deleteEvent(me, need(), await why());
    case "communities:feature": return content.setCommunityFeatured(me, need(), true, await why());
    case "communities:unfeature": return content.setCommunityFeatured(me, need(), false, await why());
    case "communities:official": return content.makeCommunityOfficial(me, need(), await why());
    case "communities:hide": return content.setCommunityRemoved(me, need(), true, await why());
    case "communities:unhide": return content.setCommunityRemoved(me, need(), false, await why());
    case "web-feeds:enable": return web.setWebFeedEnabled(me, need(), true, await why());
    case "web-feeds:disable": return web.setWebFeedEnabled(me, need(), false, await why());
    case "web-feeds:refresh": return web.refreshWebFeedSoon(me, need());
    case "web-posts:hide": return web.setWebPostHidden(me, need(), true, await why());
    case "web-posts:show": return web.setWebPostHidden(me, need(), false, await why());
    case "web-blocks:add": return web.addWebBlock(me, await body(ctx.req, web.webBlockInput));
    case "web-blocks:remove": return web.removeWebBlock(me, need(), await why());
    case "jobs:run": return data.runRefreshNow(me, await why());
    case "billing:refund": return billing.refund(me, await body(ctx.req, billing.refundInput));
    case "support:update": return support.updateTicket(me, need(), await body(ctx.req, support.ticketAction));
    case "flags:set": {
      const b = await body(ctx.req, z.object({ key: platform.flagKey, enabled: z.boolean(), description: z.string().trim().max(300).optional() }));
      return platform.upsertFlag(me, b);
    }
    case "flags:delete": return platform.deleteFlag(me, platform.flagKey.parse(id));
    case "announcements:create": return platform.createAnnouncement(me, (await body(ctx.req, z.object({ text: z.string().trim().min(3).max(300) }))).text);
    case "announcements:end": return platform.endAnnouncement(me);
    case "incidents:open": return platform.openIncident(me, await body(ctx.req, platform.incidentInput));
    case "incidents:update": return platform.updateIncident(me, need(), await body(ctx.req, platform.incidentUpdate));
  }
  return null;
}

export const consoleHandler: Handler = async (ctx) => {
  if (ctx.path[0] !== "console") return null;
  const me = requireStaff(ctx.user); // 401/403 before routing, so module names do not leak
  const [, mod = "", id, action] = ctx.path;
  if (ctx.method === "POST" && mod === "session" && id === "verify" && !action) return ok(await verifyStaffSession(ctx, ctx.user!));
  // users/<id>/role is decided inside (it depends on whether staff access changes); everything else here.
  requirePermission(ctx.user, consolePermission(ctx.method, mod, id, action));
  // Sending the code is the only console call allowed before the session is confirmed.
  if (!(ctx.method === "POST" && mod === "users" && id === "step-up" && !action)) requireStaffVerified(ctx);
  if (ctx.method === "POST" && STEP_UP.has(`${mod}:${action ?? id ?? ""}`)) await requireStepUp(ctx, ctx.user!);
  const out = ctx.method === "GET" ? await get(ctx, mod, id) : await post(ctx, me, mod, id, action);
  if (out === null || out === undefined) throw new HttpError(404, "Endpoint not found.");
  return ok(out);
};

/** Public: POST /api/contact (the /contact form). Rate-limited per IP; honeypot field `website`. */
export const contactHandler: Handler = async (ctx) => {
  if (ctx.path[0] !== "contact" || ctx.path.length !== 1 || ctx.method !== "POST") return null;
  const ip = clientIp(ctx.req);
  await rateLimit(`contact:${ip}`, 5, 3600);
  const input = await body(ctx.req, support.contactInput);
  return ok(await support.createTicket(input, ctx.user?.id ?? null, ip), 201);
};
