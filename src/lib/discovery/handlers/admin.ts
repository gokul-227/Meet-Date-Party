// Administration API v2 (PART 9). Owned by the creator-admin agent. Every admin-v2 route calls admin(ctx) first and
// every mutation writes an AuditLog row through audit(). reportsHandler is the user-facing report endpoint
// (prefix `reports-v2`, mapped by the architect in dispatch.ts).
import { notify as slackNotify, notifySecurity } from "@/lib/slack";
import { invalidatePolicies } from "@/lib/slack-events";
import { notifyReport } from "@/lib/slack";
import { z } from "zod";
import type { Prisma, User } from "@prisma/client";
import { db } from "@/lib/db";
import { paymentMode } from "../../../../modules/dating/src/server/launch";
import { assert, audit } from "@/lib/security";
import { type Ctx, type Handler, ok, body, admin, signedIn, idSchema, q, qInt } from "../http";
import { EVENT_CATEGORIES, VENUE_CATEGORIES, COMMUNITY_CATEGORIES, MUSIC_GENRES, NIGHTLIFE_VENUE_CATEGORIES, NIGHTLIFE_CATEGORIES } from "../taxonomy";
import { SETTING_KEYS, SETTING_HELP, validateSetting } from "../admin-config";
import { limitFor, screen } from "../admin-moderation";
import { priorityTargets, reportTargets } from "@/lib/admin/report-targets";
import { cityMinEvents } from "@/lib/seo";
import { adminV2Permission, requirePermission } from "@/lib/admin/permissions";
import { recordSuspension } from "@/lib/suspensions";

/** Shown to the member when staff closed a report with a suspension and wrote no reason. */
const REPORT_SUSPENSION = "We reviewed a report about your account or something you posted and decided it breaks our community guidelines.";
export const REPORT_TARGETS = ["POST", "EVENT", "VENUE", "COMMUNITY", "USER", "OUTING", "STORY", "MESSAGE", "COMMENT", "WEBPOST"] as const;
/** Open reports that hide a "From around the web" post until staff look at it. */
export const WEBPOST_AUTO_HIDE_REPORTS = 3;
export type Target = (typeof REPORT_TARGETS)[number];
const DAY = 86400000;
const noteSchema = z.object({ note: z.string().trim().max(500).default("") });

const userCard = { select: { id: true, username: true, name: true, role: true, suspended: true } } as const;
const take = (ctx: Ctx) => qInt(ctx, "take", 50, 1, 200);
const contains = (v: string | undefined) => (v ? { contains: v, mode: "insensitive" as const } : undefined);

async function notify(userId: string | null | undefined, type: string, text: string, href: string) {
  if (userId) await db.notification.create({ data: { userId, type, text, href } });
}

// ---------- events ----------
async function events(ctx: Ctx, me: User, id?: string, action?: string) {
  if (ctx.method === "GET" && !id) {
    const status = q(ctx, "status", 20);
    const where: Prisma.EventWhereInput = {
      status: status ? z.enum(["DRAFT","PENDING_REVIEW","PUBLISHED","CANCELED","REJECTED"]).parse(status) : undefined,
      title: contains(q(ctx, "q")),
      category: q(ctx, "nightlife") ? { in: NIGHTLIFE_CATEGORIES } : undefined,
    };
    const [rows, counts] = await Promise.all([
      db.event.findMany({
        where,
        orderBy: status === "PENDING_REVIEW" ? { createdAt: "asc" } : { startsAt: "desc" },
        take: take(ctx),
        select: {
          id: true, slug: true, title: true, status: true, visibility: true, startsAt: true, endsAt: true, category: true, tags: true, isAdult: true,
          sourceKey: true, city: { select: { name: true, slug: true } }, createdBy: userCard, _count: { select: { rsvps: true } },
          // what staff need to decide on a submission without leaving the queue
          description: true, imageUrl: true, createdAt: true, venue: { select: { name: true, address: true } },
        },
      }),
      db.event.groupBy({ by: ["status"], _count: true }),
    ]);
    return ok({ rows, counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) });
  }
  if (ctx.method !== "POST" || !id) return null;
  const ev = await db.event.findUnique({ where: { id } });
  assert(ev, 404, "Event not found.");
  const { note } = await body(ctx.req, noteSchema);
  let data: Prisma.EventUpdateInput;
  switch (action) {
    case "publish":
      assert(["PENDING_REVIEW", "DRAFT", "REJECTED", "CANCELED"].includes(ev.status), 409, "Event is already published.");
      data = { status: "PUBLISHED" };
      break;
    case "reject":
      data = { status: "REJECTED" };
      break;
    case "cancel":
      data = { status: "CANCELED" };
      break;
    case "hide": // removes it from listings and search; link access only
      data = { visibility: "UNLISTED" };
      break;
    case "unhide":
      data = { visibility: "PUBLIC" };
      break;
    case "feature":
      data = { tags: Array.from(new Set([...ev.tags, "featured"])) };
      break;
    case "unfeature":
      data = { tags: ev.tags.filter((t) => t !== "featured") };
      break;
    default:
      return null;
  }
  await db.event.update({ where: { id }, data });
  await audit(me.id, `admin.event.${action}`, id, note);
  if (["publish", "reject", "cancel"].includes(action!))
    await notify(ev.createdById, "event", `Your event "${ev.title}" was ${action === "publish" ? "published" : action + "ed"} by moderators.${note ? " " + note : ""}`, `/events/${ev.slug}`);
  return ok({ ok: true });
}

// ---------- venues ----------
async function venues(ctx: Ctx, me: User, id?: string, action?: string) {
  if (ctx.method === "GET" && !id) {
    const status = q(ctx, "status", 20);
    const claimed = q(ctx, "claimed") === "1";
    const nightlife = q(ctx, "nightlife") === "1";
    const where: Prisma.VenueWhereInput = {
      status: status ? z.enum(["PENDING_REVIEW","ACTIVE","HIDDEN","REJECTED"]).parse(status) : undefined,
      name: contains(q(ctx, "q")),
      claimedById: claimed ? { not: null } : undefined,
      category: nightlife ? { in: [...NIGHTLIFE_VENUE_CATEGORIES] } : undefined,
    };
    const [rows, counts] = await Promise.all([
      db.venue.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        take: take(ctx),
        select: {
          id: true, slug: true, name: true, category: true, status: true, adultOnly: true, sourceKey: true, address: true,
          city: { select: { name: true } }, claimedBy: userCard, ratingAvg: true, ratingCount: true, updatedAt: true,
        },
      }),
      db.venue.groupBy({ by: ["status"], _count: true }),
    ]);
    return ok({ rows, counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) });
  }
  if (ctx.method !== "POST" || !id) return null;
  const v = await db.venue.findUnique({ where: { id } });
  assert(v, 404, "Venue not found.");
  const { note } = await body(ctx.req, noteSchema);
  const map: Record<string, Prisma.VenueUpdateInput> = {
    approve: { status: "ACTIVE" },
    reject: { status: "REJECTED" },
    hide: { status: "HIDDEN" },
    restore: { status: "ACTIVE" },
    "revoke-claim": { claimedBy: { disconnect: true } },
  };
  if (!action || !map[action]) return null;
  if (action === "revoke-claim") assert(v.claimedById, 409, "This venue has no claim.");
  await db.venue.update({ where: { id }, data: map[action] });
  await audit(me.id, `admin.venue.${action}`, id, note);
  if (action === "revoke-claim") await notify(v.claimedById, "venue", `Your claim on ${v.name} was revoked by moderators.`, `/venues/${v.slug}`);
  return ok({ ok: true });
}

// ---------- organizers ----------
async function organizers(ctx: Ctx, me: User, id?: string, action?: string) {
  if (ctx.method === "GET" && !id) {
    const rows = await db.organizer.findMany({
      where: { name: contains(q(ctx, "q")), verified: q(ctx, "verified") ? q(ctx, "verified") === "1" : undefined },
      orderBy: [{ verified: "asc" }, { updatedAt: "desc" }],
      take: take(ctx),
      select: { id: true, slug: true, name: true, verified: true, website: true, sourceKey: true, owner: userCard, city: { select: { name: true } }, _count: { select: { events: true } } },
    });
    return ok({ rows });
  }
  if (ctx.method !== "POST" || !id || !["verify", "unverify"].includes(action ?? "")) return null;
  const o = await db.organizer.findUnique({ where: { id } });
  assert(o, 404, "Organizer not found.");
  const { note } = await body(ctx.req, noteSchema);
  await db.organizer.update({ where: { id }, data: { verified: action === "verify" } });
  await audit(me.id, `admin.organizer.${action}`, id, note);
  if (action === "verify") await notify(o.ownerId, "organizer", `${o.name} is now a verified organizer.`, `/organizers/${o.slug}`);
  return ok({ ok: true });
}

// ---------- communities ----------
async function communities(ctx: Ctx, me: User, id?: string, action?: string) {
  if (ctx.method === "GET" && !id) {
    const removed = q(ctx, "removed");
    const rows = await db.community.findMany({
      where: { name: contains(q(ctx, "q")), removed: removed ? removed === "1" : undefined },
      orderBy: { updatedAt: "desc" },
      take: take(ctx),
      select: { id: true, slug: true, name: true, category: true, visibility: true, memberCount: true, removed: true, owner: userCard, city: { select: { name: true } } },
    });
    return ok({ rows });
  }
  if (ctx.method !== "POST" || !id || !["remove", "restore"].includes(action ?? "")) return null;
  const c = await db.community.findUnique({ where: { id } });
  assert(c, 404, "Community not found.");
  const { note } = await body(ctx.req, noteSchema);
  await db.community.update({ where: { id }, data: { removed: action === "remove" } });
  await audit(me.id, `admin.community.${action}`, id, note);
  await notify(c.ownerId, "community", `Your community ${c.name} was ${action === "remove" ? "removed" : "restored"} by moderators.${note ? " " + note : ""}`, `/communities/${c.slug}`);
  return ok({ ok: true });
}

// ---------- moderation ----------
const resolveSchema = z.object({
  action: z.enum(["NONE", "REMOVE_CONTENT", "SUSPEND_USER"]).default("NONE"),
  note: z.string().trim().max(500).default(""),
});

export async function targetOwner(type: Target, id: string): Promise<string | null> {
  switch (type) {
    case "POST": return (await db.post.findUnique({ where: { id }, select: { authorId: true } }))?.authorId ?? null;
    case "EVENT": return (await db.event.findUnique({ where: { id }, select: { createdById: true } }))?.createdById ?? null;
    case "VENUE": return (await db.venue.findUnique({ where: { id }, select: { claimedById: true } }))?.claimedById ?? null;
    case "COMMUNITY": return (await db.community.findUnique({ where: { id }, select: { ownerId: true } }))?.ownerId ?? null;
    case "USER": return (await db.user.findUnique({ where: { id }, select: { id: true } }))?.id ?? null;
    case "OUTING": return (await db.outing.findUnique({ where: { id }, select: { hostId: true } }))?.hostId ?? null;
    case "STORY": return (await db.story.findUnique({ where: { id }, select: { authorId: true } }))?.authorId ?? null;
    case "MESSAGE": return (await db.message.findUnique({ where: { id }, select: { senderId: true } }))?.senderId ?? null;
    case "COMMENT": return (await db.comment.findUnique({ where: { id }, select: { authorId: true } }))?.authorId ?? null;
    case "WEBPOST": return null; // an outside post has no member behind it
  }
}

export async function removeTarget(type: Target, id: string, suspension: { reason?: string; actorId?: string } = {}) {
  switch (type) {
    case "WEBPOST": await db.webPost.update({ where: { id }, data: { hidden: true, hiddenReason: "removed after a report" } }); break;
    case "POST": await db.post.update({ where: { id }, data: { removed: true } }); break;
    case "EVENT": await db.event.update({ where: { id }, data: { status: "CANCELED", visibility: "UNLISTED" } }); break;
    case "VENUE": await db.venue.update({ where: { id }, data: { status: "HIDDEN" } }); break;
    case "COMMUNITY": await db.community.update({ where: { id }, data: { removed: true } }); break;
    case "USER":
      await db.$transaction(async tx => {
        const updated = await tx.user.updateMany({ where: { id, role: { not: "ADMIN" }, deletionRequestedAt: null }, data: { suspended: true } });
        assert(updated.count, 403, "This account cannot be suspended here.");
        await tx.session.deleteMany({ where: { userId: id } });
        await recordSuspension(tx, id, suspension.reason || REPORT_SUSPENSION, suspension.actorId ?? null);
      });
      break;
    case "OUTING": await db.outing.update({ where: { id }, data: { status: "CANCELED" } }); break;
    case "STORY": await db.story.update({ where: { id }, data: { expiresAt: new Date() } }); break;
    case "MESSAGE": await db.message.update({ where: { id }, data: { body: "[removed by moderators]", mediaId: null } }); break;
    case "COMMENT": await db.comment.deleteMany({ where: { id } }); break;
  }
}

async function reports(ctx: Ctx, me: User, id?: string, action?: string) {
  if (ctx.method === "GET" && !id) {
    const status = z.enum(["OPEN", "RESOLVED", "DISMISSED"]).default("OPEN").parse(q(ctx, "status", 20));
    const type = q(ctx, "type", 20);
    const [rows, counts] = await Promise.all([
      db.report.findMany({
        where: { status, targetType: type || undefined },
        orderBy: { createdAt: status === "OPEN" ? "asc" : "desc" },
        take: take(ctx),
        include: { reporter: userCard, post: { select: { id: true, preview: true, authorId: true, removed: true } } },
      }),
      db.report.groupBy({ by: ["targetType"], where: { status: "OPEN" }, _count: true }),
    ]);
    const priority = await priorityTargets();
    const targets = await reportTargets(rows.map((r) => ({ type: r.targetType, id: r.targetId ?? r.postId })));
    return ok({ rows: rows.map((r) => ({ ...r, target: targets.get(`${r.targetType}:${r.targetId ?? r.postId}`) ?? null, priority: r.status === "OPEN" && priority.has(`${r.targetType}:${r.targetId ?? r.postId}`) })).sort((a, b) => Number(b.priority) - Number(a.priority)), openByType: Object.fromEntries(counts.map((c) => [c.targetType, c._count])) });
  }
  if (ctx.method !== "POST" || !id || !["resolve", "dismiss"].includes(action ?? "")) return null;
  const r = await db.report.findUnique({ where: { id } });
  assert(r, 404, "Report not found.");
  assert(r.status === "OPEN", 409, "Report is already closed.");
  const data = await body(ctx.req, resolveSchema);
  const type = r.targetType as Target;
  const targetId = r.targetId ?? r.postId;
  if (action === "resolve" && data.action !== "NONE") {
    assert(targetId && REPORT_TARGETS.includes(type), 400, "Report has no actionable target.");
    if (data.action === "REMOVE_CONTENT") await removeTarget(type, targetId);
    if (data.action === "SUSPEND_USER") {
      const owner = await targetOwner(type, targetId);
      assert(owner, 404, "No owner to suspend for this target.");
      const ownerUser = await db.user.findUnique({ where: { id: owner }, select: { role: true } });
      assert(ownerUser?.role !== "ADMIN", 403, "Administrators cannot be suspended here.");
      await removeTarget("USER", owner, { reason: data.note, actorId: me.id });
      await audit(me.id, "admin.user.suspend", owner, `report ${r.id}`);
      notifySecurity("Account suspended (sessions revoked)", { user: owner, by: `@${me.username}`, via: `report ${r.id}` });
    }
  }
  const resolution = `${action === "resolve" ? data.action : "DISMISSED"}${data.note ? ": " + data.note : ""}`;
  await db.report.update({ where: { id }, data: { reviewerId: me.id, status: action === "resolve" ? "RESOLVED" : "DISMISSED", resolution } });
  await audit(me.id, `admin.report.${action}`, id, `${type}:${targetId ?? ""} ${resolution}`);
  await notify(r.reporterId, "report", `Your report was reviewed: ${action === "resolve" && data.action !== "NONE" ? "action taken" : "no action needed"}.`, "/settings#appeals");
  return ok({ ok: true });
}

// ---------- age verification ----------
async function age(ctx: Ctx, me: User, id?: string, action?: string) {
  if (ctx.method === "GET" && !id) {
    const status = q(ctx, "status", 20) ?? "PENDING";
    const rows = await db.ageVerification.findMany({ where: { status }, orderBy: { createdAt: "asc" }, take: take(ctx), include: { user: userCard } });
    return ok({ rows });
  }
  if (ctx.method !== "POST" || !id || !["approve", "reject"].includes(action ?? "")) return null;
  const v = await db.ageVerification.findUnique({ where: { id } });
  assert(v, 404, "Verification not found.");
  assert(v.status === "PENDING", 409, "Verification already reviewed.");
  const { note } = await body(ctx.req, noteSchema);
  await db.ageVerification.update({ where: { id }, data: { status: action === "approve" ? "APPROVED" : "REJECTED", note, reviewedBy: me.id } });
  await audit(me.id, `admin.age.${action}`, id, note);
  await notify(v.userId, "age", action === "approve" ? "Your age verification was approved." : "Your age verification was not approved.", "/settings");
  return ok({ ok: true });
}

// ---------- payments / payouts / subscriptions ----------
async function payments(ctx: Ctx) {
  if (ctx.method !== "GET") return null;
  const n = take(ctx);
  const [subs, ppv, tips] = await Promise.all([
    db.paymentTransaction.findMany({ orderBy: { createdAt: "desc" }, take: n, include: { user: userCard, subscription: { select: { creator: userCard } } } }),
    db.postPurchase.findMany({ orderBy: { createdAt: "desc" }, take: n, include: { user: userCard, post: { select: { id: true, author: userCard } } } }),
    db.tip.findMany({ orderBy: { createdAt: "desc" }, take: n, include: { sender: userCard, recipient: userCard } }),
  ]);
  const rows = [
    ...subs.map((t) => ({ id: t.id, kind: "SUBSCRIPTION", amountCents: t.amountCents, currency: t.currency, status: t.status, provider: t.provider, payer: t.user, payee: t.subscription.creator, createdAt: t.createdAt })),
    ...ppv.map((t) => ({ id: t.id, kind: "PPV", amountCents: t.amountCents, currency: t.currency, status: t.status, provider: t.provider, payer: t.user, payee: t.post.author, createdAt: t.createdAt })),
    ...tips.map((t) => ({ id: t.id, kind: "TIP", amountCents: t.amountCents, currency: t.currency, status: t.status, provider: t.provider, payer: t.sender, payee: t.recipient, createdAt: t.createdAt })),
  ].sort((a, b) => +b.createdAt - +a.createdAt);
  return ok({ rows: rows.slice(0, n), mode: paymentMode() === "sandbox" ? "sandbox" : "disabled" });
}

async function payouts(ctx: Ctx, me: User, id?: string, action?: string) {
  if (ctx.method === "GET" && !id) {
    const status = q(ctx, "status", 30);
    const rows = await db.payout.findMany({ where: { status: status || undefined }, orderBy: { createdAt: "desc" }, take: take(ctx), include: { user: userCard } });
    return ok({ rows });
  }
  if (ctx.method !== "POST" || !id || !["approve", "reject"].includes(action ?? "")) return null;
  const p = await db.payout.findUnique({ where: { id } });
  assert(p, 404, "Payout not found.");
  assert(p.status === "PENDING_REVIEW", 409, "Payout already reviewed.");
  const { note } = await body(ctx.req, noteSchema);
  // Sandbox: approval records the decision only; no money moves (ADR-009).
  await db.payout.update({ where: { id }, data: { status: action === "approve" ? "APPROVED" : "REJECTED" } });
  await audit(me.id, `admin.payout.${action}`, id, note);
  const amount = `€${(p.amountCents / 100).toFixed(2)}`;
  await notify(p.userId, "payout", action === "approve"
    ? `Your payout request of ${amount} was approved. While billing is off, no money is sent.`
    : `Your payout request of ${amount} was not approved${note.trim() ? `: ${note.trim().slice(0, 300)}` : "."}`, "/creator/earnings");
  return ok({ ok: true });
}

async function subscriptions(ctx: Ctx) {
  if (ctx.method !== "GET") return null;
  const status = q(ctx, "status", 20);
  const [rows, counts] = await Promise.all([
    db.subscription.findMany({
      where: { status: status ? z.enum(["PENDING","ACTIVE","CANCELED","EXPIRED"]).parse(status) : undefined },
      orderBy: { updatedAt: "desc" },
      take: take(ctx),
      include: { subscriber: userCard, creator: userCard },
    }),
    db.subscription.groupBy({ by: ["status"], _count: true }),
  ]);
  return ok({ rows, counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) });
}

// ---------- analytics / seo ----------
async function analytics(ctx: Ctx) {
  if (ctx.method !== "GET") return null;
  const days = qInt(ctx, "days", 30, 7, 365);
  const since = new Date(Date.now() - days * DAY);
  const [usersPerDay, eventsByCity, rsvps, outings, totals] = await Promise.all([
    db.$queryRaw<{ day: Date; count: bigint }[]>`SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::bigint AS count FROM "User" WHERE "createdAt" >= ${since} GROUP BY 1 ORDER BY 1`,
    db.$queryRaw<{ name: string; count: bigint }[]>`SELECT c."name", COUNT(e.id)::bigint AS count FROM "Event" e JOIN "City" c ON c.id = e."cityId" WHERE e."startsAt" >= now() AND e.status = 'PUBLISHED' GROUP BY c."name" ORDER BY count DESC LIMIT 15`,
    db.eventRsvp.groupBy({ by: ["status"], where: { createdAt: { gte: since } }, _count: true }),
    db.outing.groupBy({ by: ["status"], where: { createdAt: { gte: since } }, _count: true }),
    Promise.all([db.user.count(), db.event.count(), db.venue.count(), db.community.count({ where: { removed: false } }), db.outing.count()]),
  ]);
  return ok({
    days,
    usersPerDay: usersPerDay.map((r) => ({ day: r.day.toISOString().slice(0, 10), count: Number(r.count) })),
    eventsByCity: eventsByCity.map((r) => ({ name: r.name, count: Number(r.count) })),
    rsvpsByStatus: Object.fromEntries(rsvps.map((r) => [r.status, r._count])),
    outingsByStatus: Object.fromEntries(outings.map((r) => [r.status, r._count])),
    totals: { users: totals[0], events: totals[1], venues: totals[2], communities: totals[3], outings: totals[4] },
    matches: { note: "Dating keeps its own database, so its matches are counted there.", href: "/admin/dating" },
  });
}

export async function seoCities(minEvents = 1) {
  const rows = await db.$queryRaw<{ slug: string; name: string; countryCode: string; events: bigint; venues: bigint; communities: bigint }[]>`
    SELECT c.slug, c.name, c."countryCode",
      (SELECT COUNT(*) FROM "Event" e WHERE e."cityId" = c.id AND e.status = 'PUBLISHED' AND e.visibility = 'PUBLIC' AND e."startsAt" >= now())::bigint AS events,
      (SELECT COUNT(*) FROM "Venue" v WHERE v."cityId" = c.id AND v.status = 'ACTIVE')::bigint AS venues,
      (SELECT COUNT(*) FROM "Community" m WHERE m."cityId" = c.id AND m.visibility = 'PUBLIC' AND m.removed = false)::bigint AS communities
    FROM "City" c
    WHERE c.featured = true OR EXISTS (SELECT 1 FROM "Event" e WHERE e."cityId" = c.id AND e.status = 'PUBLISHED' AND e.visibility = 'PUBLIC' AND e."startsAt" >= now())
       OR EXISTS (SELECT 1 FROM "Venue" v WHERE v."cityId" = c.id AND v.status = 'ACTIVE')
    ORDER BY events DESC, c.population DESC LIMIT 500`;
  return rows.map((r) => {
    const events = Number(r.events), venues = Number(r.venues), communities = Number(r.communities);
    return { slug: r.slug, name: r.name, countryCode: r.countryCode, events, venues, communities, indexable: events >= minEvents, path: `/cities/${r.slug}` };
  });
}

async function seo(ctx: Ctx) {
  if (ctx.method !== "GET") return null;
  const min = await cityMinEvents();
  const cities = await seoCities(min);
  return ok({ minEvents: min, cities, sitemap: "/sitemap.xml", robots: "/robots.txt" });
}

// ---------- categories / config / audit ----------
const KINDS = ["EVENT", "VENUE", "COMMUNITY", "GENRE"] as const;
export function defaultCategories() {
  return [
    ...EVENT_CATEGORIES.map(([slug, label], i) => ({ kind: "EVENT", slug, label, position: i })),
    ...VENUE_CATEGORIES.map(([slug, label], i) => ({ kind: "VENUE", slug, label, position: i })),
    ...COMMUNITY_CATEGORIES.map((slug, i) => ({ kind: "COMMUNITY", slug, label: slug.charAt(0) + slug.slice(1).toLowerCase(), position: i })),
    ...MUSIC_GENRES.map((slug, i) => ({ kind: "GENRE", slug, label: slug.replace(/-/g, " "), position: i })),
  ];
}

async function categories(ctx: Ctx, me: User, id?: string, action?: string) {
  if (ctx.method === "GET" && !id) {
    const kind = q(ctx, "kind", 20);
    const rows = await db.category.findMany({ where: { kind: kind || undefined }, orderBy: [{ kind: "asc" }, { position: "asc" }] });
    return ok({ rows, kinds: KINDS });
  }
  if (ctx.method !== "POST") return null;
  if (id === "seed") {
    let created = 0;
    for (const c of defaultCategories()) {
      const r = await db.category.upsert({ where: { kind_slug: { kind: c.kind, slug: c.slug } }, create: c, update: {} });
      if (+r.createdAt === +r.updatedAt) created++;
    }
    await audit(me.id, "admin.category.seed", "category", `${created} created`);
    return ok({ ok: true, created });
  }
  const input = z.object({
    kind: z.enum(KINDS),
    slug: z.string().trim().min(1).max(40).regex(/^[a-zA-Z0-9_-]+$/),
    label: z.string().trim().min(1).max(80),
    enabled: z.boolean().default(true),
    position: z.number().int().min(0).max(1000).default(0),
  });
  if (!id) {
    const data = await body(ctx.req, input);
    const row = await db.category.create({ data });
    await audit(me.id, "admin.category.create", row.id, `${data.kind}:${data.slug}`);
    return ok(row, 201);
  }
  if (action !== "update") return null;
  const data = await body(ctx.req, input.pick({ label: true, enabled: true, position: true }).partial());
  const row = await db.category.update({ where: { id }, data });
  await audit(me.id, "admin.category.update", id, JSON.stringify(data));
  return ok(row);
}

async function config(ctx: Ctx, me: User) {
  if (ctx.method === "GET") {
    const rows = await db.platformSetting.findMany({ where: { key: { in: SETTING_KEYS } } });
    return ok({ keys: SETTING_KEYS.map((key) => ({ key, help: SETTING_HELP[key], value: rows.find((r) => r.key === key)?.value ?? null, updatedAt: rows.find((r) => r.key === key)?.updatedAt ?? null })) });
  }
  const { key, value, reset } = await body(ctx.req, z.object({ key: z.string().max(80), value: z.unknown().optional(), reset: z.boolean().optional() }));
  if (reset) {
    // Back to the built-in default (used by Undo after a first change): the stored row goes, the audit row stays.
    assert((SETTING_KEYS as string[]).includes(key), 400, "Unknown setting.");
    await db.platformSetting.deleteMany({ where: { key } });
    await audit(me.id, "admin.config.reset", key, "default");
    if (key.startsWith("slack.")) invalidatePolicies();
    return ok({ ok: true });
  }
  const v = validateSetting(key, value);
  assert(v.ok, 400, v.ok ? "" : v.error);
  const json = v.value as Prisma.InputJsonValue;
  await db.platformSetting.upsert({ where: { key }, create: { key, value: json, updatedBy: me.id }, update: { value: json, updatedBy: me.id } });
  await audit(me.id, "admin.config.set", key, JSON.stringify(json).slice(0, 500));
  if (key.startsWith("slack.")) {
    invalidatePolicies();
    slackNotify("security.change", ":closed_lock_with_key: Slack alert settings changed", { setting: key, value: JSON.stringify(json).slice(0, 200), by: `@${me.username}` }, { force: true });
  }
  return ok({ ok: true });
}

async function auditLog(ctx: Ctx) {
  if (ctx.method !== "GET") return null;
  const search = q(ctx, "q");
  const cursor = q(ctx, "cursor");
  const rows = await db.auditLog.findMany({
    where: search ? { OR: [{ action: contains(search) }, { targetId: search }, { detail: contains(search) }, { actor: { username: contains(search) } }] } : undefined,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take(ctx) + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: { actor: { select: { username: true, name: true } } },
  });
  const n = take(ctx);
  return ok({ rows: rows.slice(0, n), nextCursor: rows.length > n ? rows[n - 1].id : null });
}

async function overview(ctx: Ctx) {
  if (ctx.method !== "GET") return null;
  const [pendingEvents, pendingVenues, openReports, pendingAge, pendingPayouts, unverifiedOrganizers] = await Promise.all([
    db.event.count({ where: { status: "PENDING_REVIEW" } }),
    db.venue.count({ where: { status: "PENDING_REVIEW" } }),
    db.report.count({ where: { status: "OPEN" } }),
    db.ageVerification.count({ where: { status: "PENDING" } }),
    db.payout.count({ where: { status: "PENDING_REVIEW" } }),
    db.organizer.count({ where: { verified: false } }),
  ]);
  return ok({ pendingEvents, pendingVenues, openReports, pendingAge, pendingPayouts, unverifiedOrganizers });
}

export const ADMIN_MODULES = ["overview", "events", "venues", "organizers", "communities", "reports", "age", "payments", "payouts", "subscriptions", "analytics", "seo", "categories", "config", "audit"] as const;

export const adminHandler: Handler = async (ctx) => {
  if (ctx.path[0] !== "admin-v2") return null;
  const me = admin(ctx); // 401/403 before any routing so unknown admin-v2 paths do not leak existence
  const [, mod, id, action] = ctx.path;
  requirePermission(me, adminV2Permission(ctx.method, mod ?? "")); // SEC-007 per-module least privilege
  switch (mod) {
    case "overview": return overview(ctx);
    case "events": return events(ctx, me, id, action);
    case "venues": return venues(ctx, me, id, action);
    case "organizers": return organizers(ctx, me, id, action);
    case "communities": return communities(ctx, me, id, action);
    case "reports": return reports(ctx, me, id, action);
    case "age": return age(ctx, me, id, action);
    case "payments": return payments(ctx);
    case "payouts": return payouts(ctx, me, id, action);
    case "subscriptions": return subscriptions(ctx);
    case "analytics": return analytics(ctx);
    case "seo": return seo(ctx);
    case "categories": return categories(ctx, me, id, action);
    case "config": return config(ctx, me);
    case "audit": return auditLog(ctx);
  }
  return null;
};

// ---------- user-facing reports (prefix reports-v2) ----------
const reportInput = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: idSchema,
  reason: z.string().trim().min(3).max(1000),
});

export const reportsHandler: Handler = async (ctx) => {
  if (ctx.path[0] !== "reports-v2") return null;
  const u = signedIn(ctx);
  if (ctx.method === "GET" && ctx.path[1] === "mine") {
    const rows = await db.report.findMany({ where: { reporterId: u.id }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, targetType: true, targetId: true, status: true, createdAt: true } });
    return ok({ rows });
  }
  if (ctx.method !== "POST" || ctx.path.length !== 1) return null;
  await limitFor("report", u.id);
  const data = await body(ctx.req, reportInput);
  const owner = await targetOwner(data.targetType, data.targetId);
  const exists = owner !== null || (data.targetType === "VENUE" && !!(await db.venue.findUnique({ where: { id: data.targetId }, select: { id: true } })))
    || (data.targetType === "EVENT" && !!(await db.event.findUnique({ where: { id: data.targetId }, select: { id: true } })))
    || (data.targetType === "WEBPOST" && !!(await db.webPost.findUnique({ where: { id: data.targetId }, select: { id: true } })));
  assert(exists, 404, "Reported item not found.");
  assert(!(data.targetType === "USER" && data.targetId === u.id), 400, "You cannot report yourself.");
  const dupe = await db.report.findFirst({ where: { reporterId: u.id, targetType: data.targetType, targetId: data.targetId, status: "OPEN" } });
  if (dupe) return ok({ id: dupe.id, duplicate: true });
  const flagged = !(await screen(data.reason)).ok;
  const r = await db.report.create({
    data: { reporterId: u.id, targetType: data.targetType, targetId: data.targetId, postId: data.targetType === "POST" ? data.targetId : null, reason: data.reason },
  });
  await audit(u.id, "report.create", r.id, `${data.targetType}:${data.targetId}${flagged ? " (reason contains blocked terms)" : ""}`);
  notifyReport(r.id, data.targetType, flagged);
  if (data.targetType === "WEBPOST") {
    // Outside posts have no owner to answer for them: enough open reports hide one until staff decide.
    const open = await db.report.count({ where: { targetType: "WEBPOST", targetId: data.targetId, status: "OPEN" } });
    if (open >= WEBPOST_AUTO_HIDE_REPORTS)
      await db.webPost.updateMany({ where: { id: data.targetId, hidden: false }, data: { hidden: true, hiddenReason: `${open} reports, waiting for staff` } });
  }
  return ok({ id: r.id, duplicate: false }, 201);
};
