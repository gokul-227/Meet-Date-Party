import { upcomingCommunityEvent } from "@/lib/hubs/communities-server";
import { isActiveCommunity } from "@/lib/official";
import { can } from "@/lib/admin/permissions";
import { visiblePeer } from "../chat-access";
// Communities, groups and professional networks (Meetup / Facebook Groups / LinkedIn-inspired).
// PUBLIC communities are joined instantly; PRIVATE ones need admin approval and hide content from non-members.
import { z } from "zod";
import type { Prisma, User } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError, assert, audit, rateLimit } from "@/lib/security";
import { type Ctx, type Handler, ok, body, signedIn, q, qInt, slugify, idSchema } from "../http";
import { COMMUNITY_CATEGORIES } from "../taxonomy";
import { assertAllowedText } from "../admin-moderation";
import { blockedIds, notify, notifyOnce, syncConversation, userCardSelect } from "../social-core";
import { canSeeCommunityContent, isCommunityAdmin, type Membership } from "../social-logic";

const KINDS = ["GROUP", "COMMUNITY", "PROFESSIONAL"] as const;
const createSchema = z.object({
  name: z.string().trim().min(3).max(80),
  description: z.string().trim().max(4000).default(""),
  category: z.enum(COMMUNITY_CATEGORIES),
  kind: z.enum(KINDS).default("GROUP"),
  visibility: z.enum(["PUBLIC", "PRIVATE"]).default("PUBLIC"),
  citySlug: z.string().max(120).optional().nullable(),
});

const cardInclude = { city: { select: { slug: true, name: true } }, owner: { select: userCardSelect } } satisfies Prisma.CommunityInclude;

async function membership(communityId: string, user: User | null): Promise<Membership> {
  if (!user) return null;
  return db.communityMember.findUnique({ where: { communityId_userId: { communityId, userId: user.id } }, select: { role: true, status: true } });
}
async function recount(communityId: string) {
  await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Community" WHERE id = ${communityId} FOR UPDATE`;
    const n = await tx.communityMember.count({ where: { communityId, status: "ACTIVE" } });
    await tx.community.update({ where: { id: communityId }, data: { memberCount: n } });
  });
}
/** Keeps the community chat in sync with ACTIVE members (only if the chat exists). */
async function syncChat(c: { id: string; name: string; conversationId: string | null }) {
  if (!c.conversationId) return;
  const ids = (await db.communityMember.findMany({ where: { communityId: c.id, status: "ACTIVE" }, select: { userId: true } })).map((m) => m.userId);
  await syncConversation({ id: c.conversationId, kind: "COMMUNITY", contextId: c.id, title: c.name, userIds: ids, exact: true });
}

/** Creates the community chat if it does not exist yet, then syncs it. A new member finds it under Group chats at once. */
async function ensureChat(c: { id: string; name: string; conversationId: string | null }) {
  const ids = (await db.communityMember.findMany({ where: { communityId: c.id, status: "ACTIVE" }, select: { userId: true } })).map((x) => x.userId);
  const conversationId = await syncConversation({ id: c.conversationId, kind: "COMMUNITY", contextId: c.id, title: c.name, userIds: ids, exact: true });
  if (conversationId !== c.conversationId) await db.community.update({ where: { id: c.id }, data: { conversationId } });
  return conversationId;
}

async function load(slug: string, user: User | null) {
  const c = await db.community.findUnique({ where: { slug }, include: cardInclude });
  if (!c || (c.removed && user?.role !== "ADMIN")) throw new HttpError(404, "Community not found.");
  const m = await membership(c.id, user);
  if (m?.status === "BANNED") throw new HttpError(404, "Community not found.");
  return { c, m, isAdmin: user?.role === "ADMIN", canSee: canSeeCommunityContent(c, m, user?.role === "ADMIN") };
}

export const communitiesHandler: Handler = async (ctx) => {
  if (ctx.path[0] !== "communities") return null;
  const [, slug, sub] = ctx.path;

  if (!slug) {
    if (ctx.method === "POST") return create(ctx);
    const where: Prisma.CommunityWhereInput = { removed: false };
    const city = q(ctx, "city");
    if (city) where.city = { slug: city };
    const category = q(ctx, "category");
    if (category && (COMMUNITY_CATEGORIES as readonly string[]).includes(category)) where.category = category;
    const kind = q(ctx, "kind");
    if (kind && (KINDS as readonly string[]).includes(kind)) where.kind = kind;
    const search = q(ctx, "q");
    if (search) where.OR = [{ name: { contains: search, mode: "insensitive" } }, { description: { contains: search, mode: "insensitive" } }];
    if (ctx.user) where.members = { none: { userId: ctx.user.id, status: "BANNED" } };
    const rows = await db.community.findMany({
      where, include: { ...cardInclude, _count: { select: { events: { where: upcomingCommunityEvent() } } } },
      orderBy: [{ memberCount: "desc" }, { createdAt: "desc" }], take: qInt(ctx, "limit", 48, 1, 100),
    });
    const items = rows.map(({ _count, ...c }) => ({ ...c, upcomingEvents: _count.events }));
    // Communities with members or upcoming events first; the order within each group is kept.
    return ok({ items: [...items.filter(isActiveCommunity), ...items.filter((c) => !isActiveCommunity(c))] });
  }
  if (slug === "mine" && ctx.method === "GET") {
    const user = signedIn(ctx);
    const rows = await db.communityMember.findMany({
      where: { userId: user.id, status: { in: ["ACTIVE", "PENDING"] }, community: { removed: false } },
      include: { community: { include: cardInclude } },
      orderBy: { updatedAt: "desc" },
    });
    const ids = rows.filter((r) => r.status === "ACTIVE").map((r) => r.communityId);
    const manage = rows.filter((r) => r.status === "ACTIVE" && isCommunityAdmin(r)).map((r) => r.communityId);
    const blocked = await blockedIds(user.id);
    const [events, posts, waiting] = await Promise.all([
      db.event.findMany({
        where: { communityId: { in: ids }, isAdult: false, AND: [upcomingCommunityEvent()], OR: [{ createdById: null }, { createdBy: visiblePeer(user.id) }] },
        select: { communityId: true, slug: true, title: true, startsAt: true, timezone: true },
        orderBy: { startsAt: "asc" },
        distinct: ["communityId"],
      }),
      db.post.findMany({
        where: { communityId: { in: ids }, published: true, removed: false, author: { suspended: false }, authorId: { notIn: [...blocked] } },
        select: { communityId: true, body: true, createdAt: true, author: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        distinct: ["communityId"],
      }),
      db.communityMember.groupBy({ by: ["communityId"], where: { communityId: { in: manage }, status: "PENDING" }, _count: true }),
    ]);
    return ok({
      items: rows.map((r) => {
        const post = posts.find((p) => p.communityId === r.communityId);
        return {
          ...r.community,
          myRole: r.role,
          myStatus: r.status,
          pendingCount: waiting.find((w) => w.communityId === r.communityId)?._count ?? 0,
          nextEvent: events.find((e) => e.communityId === r.communityId) ?? null,
          lastPost: post ? { body: post.body.slice(0, 140), createdAt: post.createdAt, author: post.author.name } : null,
        };
      }),
    });
  }

  const { c, m, canSee } = await load(slug, ctx.user);
  const isAdmin = can(ctx.user, "content.moderate");
  const amAdmin = can(ctx.user, "content.moderate") || isCommunityAdmin(m);

  if (ctx.method === "GET") {
    if (!sub)
      return ok({ ...c, myRole: m?.role ?? null, myStatus: m?.status ?? null, canSee, canManage: amAdmin, pendingCount: amAdmin ? await db.communityMember.count({ where: { communityId: c.id, status: "PENDING" } }) : 0 });
    if (sub === "members") {
      const wantPending = q(ctx, "status") === "PENDING";
      if (wantPending) assert(amAdmin, 403, "Only admins can see pending requests.");
      else {
        // Member lists are a signed-in detail (sign-up gate); the count stays public on the community itself.
        assert(ctx.user, 401, "Sign up to see who's in this community.");
        assert(canSee, 403, "Join this private community to see its members.");
      }
      const blocked = await blockedIds(ctx.user?.id);
      const rows = await db.communityMember.findMany({
        where: { communityId: c.id, status: wantPending ? "PENDING" : amAdmin && q(ctx, "status") === "BANNED" ? "BANNED" : "ACTIVE", user: { suspended: false } },
        include: { user: { select: { ...userCardSelect, profile: { select: { headline: true } } } } },
        orderBy: [{ role: "desc" }, { createdAt: "asc" }],
        take: 200,
      });
      return ok({ items: rows.filter((r) => !blocked.has(r.userId)).map((r) => ({ user: { ...r.user, profile: undefined }, headline: r.user.profile?.headline ?? "", role: r.role, status: r.status, since: r.createdAt })) });
    }
    if (sub === "posts") {
      assert(canSee, 403, "Join this private community to see its discussion.");
      const blocked = await blockedIds(ctx.user?.id);
      const posts = await db.post.findMany({
        where: { communityId: c.id, published: true, removed: false, author: { suspended: false }, authorId: { notIn: [...blocked] } },
        include: { author: { select: userCardSelect }, _count: { select: { likes: true, comments: true } } },
        orderBy: { createdAt: "desc" },
        take: 50,
      });
      return ok({ items: posts.map((p) => ({ id: p.id, body: p.body, author: p.author, createdAt: p.createdAt, likeCount: p._count.likes, commentCount: p._count.comments, mine: p.authorId === ctx.user?.id })) });
    }
    if (sub === "events") {
      const events = await db.event.findMany({
        where: { communityId: c.id, status: "PUBLISHED", visibility: "PUBLIC", OR: [{ createdById: null }, { createdBy: visiblePeer(ctx.user?.id) }], schedule: { effectiveEnd: { gt: new Date() } }, ...(ctx.user && q(ctx, "adult") === "1" ? {} : { isAdult: false }) },
        select: { id: true, slug: true, title: true, startsAt: true, timezone: true, venueName: true, imageUrl: true, category: true, city: { select: { name: true } }, createdById: true },
        orderBy: { startsAt: "asc" },
        take: 50,
      });
      return ok({ items: events.map(({ createdById, ...e }) => ({ ...e, mine: !!ctx.user && createdById === ctx.user.id })) });
    }
    return null;
  }

  // ── POST actions ──
  const user = signedIn(ctx);
  await rateLimit(`community-act:${user.id}`, 120, 3600);
  if (sub === "join") {
    assert(!m || m.status !== "ACTIVE", 409, "You are already a member.");
    assert(m?.status !== "PENDING", 409, "Your request is waiting for approval.");
    const status = c.visibility === "PRIVATE" ? "PENDING" : "ACTIVE";
    const joined = await db.communityMember.createMany({
      data: [{ communityId: c.id, userId: user.id, status }], skipDuplicates: true,
    });
    assert(joined.count, 409, "Your membership changed. Refresh and try again.");
    await recount(c.id);
    if (status === "ACTIVE") await ensureChat(c);
    else await syncChat(c);
    if (status === "PENDING") {
      const admins = await db.communityMember.findMany({ where: { communityId: c.id, status: "ACTIVE", role: { in: ["OWNER", "ADMIN"] } }, select: { userId: true } });
      for (const a of admins) await notifyOnce(a.userId, "community", `${user.name} asked to join ${c.name}.`, `/communities/${c.slug}?tab=members`, undefined, user.id);
    }
    return ok({ status });
  }
  if (sub === "leave") {
    assert(m && ["ACTIVE", "PENDING"].includes(m.status), 409, "You are not a member.");
    assert(m.role !== "OWNER", 400, "Owners cannot leave. Transfer ownership or delete the community.");
    await db.communityMember.delete({ where: { communityId_userId: { communityId: c.id, userId: user.id }, status: m.status, role: m.role } });
    await recount(c.id);
    await syncChat(c);
    return ok({ status: null });
  }
  if (sub === "members") {
    const d = await body(ctx.req, z.object({ userId: idSchema, action: z.enum(["approve", "reject", "ban", "unban", "promote", "demote", "remove"]) }));
    assert(amAdmin, 403, "Only community admins can manage members.");
    const target = await db.communityMember.findUnique({ where: { communityId_userId: { communityId: c.id, userId: d.userId } } });
    assert(target, 404, "Member not found.");
    assert(target.role !== "OWNER", 403, "The owner cannot be changed.");
    if (d.action === "reject") assert(target.status === "PENDING", 409, "No pending request.");
    if (["promote", "demote", "remove"].includes(d.action)) assert(target.status === "ACTIVE", 409, "Choose an active member.");
    if (["promote", "demote"].includes(d.action)) assert(m?.role === "OWNER" || isAdmin, 403, "Only the owner can change roles.");
    if (target.role === "ADMIN" && ["ban", "remove"].includes(d.action)) assert(m?.role === "OWNER" || isAdmin, 403, "Only the owner can remove admins.");
    const where = { id: target.id, status: target.status, role: target.role };
    if (d.action === "approve") {
      assert(target.status === "PENDING", 409, "No pending request.");
      await db.communityMember.update({ where, data: { status: "ACTIVE" } });
      await notify(d.userId, "community", `You're now a member of ${c.name}.`, `/communities/${c.slug}`);
    } else if (d.action === "reject" || d.action === "remove") await db.communityMember.delete({ where });
    else if (d.action === "ban") await db.communityMember.update({ where, data: { status: "BANNED", role: "MEMBER" } });
    else if (d.action === "unban") {
      assert(target.status === "BANNED", 409, "Not banned.");
      await db.communityMember.delete({ where });
    } else if (d.action === "promote") await db.communityMember.update({ where, data: { role: "ADMIN" } });
    else await db.communityMember.update({ where, data: { role: "MEMBER" } });
    await audit(user.id, `community.member.${d.action}`, c.id, `user=${d.userId}`);
    await recount(c.id);
    if (d.action === "approve") await ensureChat(c);
    else await syncChat(c);
    return ok({ ok: true });
  }
  if (sub === "posts") {
    assert(m?.status === "ACTIVE", 403, "Join this community to post.");
    assert(user.emailVerifiedAt, 403, "Verify your email address first.");
    const d = await body(ctx.req, z.object({ body: z.string().trim().min(1).max(5000) }));
    await assertAllowedText(d.body);
    await rateLimit(`community-post:${user.id}`, 30, 3600);
    const p = await db.post.create({
      data: { authorId: user.id, body: d.body, preview: d.body.slice(0, 280), visibility: "PUBLIC", published: true, consentConfirmed: true, communityId: c.id },
    });
    return ok({ id: p.id }, 201);
  }
  if (sub === "posts-delete") {
    const d = await body(ctx.req, z.object({ postId: idSchema }));
    const p = await db.post.findFirst({ where: { id: d.postId, communityId: c.id } });
    assert(p, 404, "Post not found.");
    assert(p.authorId === user.id || amAdmin, 403, "You cannot delete this post.");
    await db.post.update({ where: { id: p.id }, data: { removed: true } });
    if (p.authorId !== user.id) await audit(user.id, "community.post.remove", p.id, `community=${c.id}`);
    return ok({ ok: true });
  }
  if (sub === "events-remove") {
    // Takes the event out of the community; the event itself stays.
    const d = await body(ctx.req, z.object({ eventId: idSchema }));
    const e = await db.event.findFirst({ where: { id: d.eventId, communityId: c.id }, select: { id: true, createdById: true } });
    assert(e, 404, "Event not found.");
    assert(e.createdById === user.id || amAdmin, 403, "Only its organizer or a community admin can do this.");
    await db.event.update({ where: { id: e.id }, data: { communityId: null } });
    if (e.createdById !== user.id) await audit(user.id, "community.event.remove", c.id, `event=${e.id}`);
    return ok({ ok: true });
  }
  if (sub === "chat") {
    assert(m?.status === "ACTIVE", 403, "Only active members can join the community chat.");
    return ok({ conversationId: await ensureChat(c) });
  }
  if (sub === "update") {
    assert(amAdmin, 403, "Only community admins can edit.");
    const d = await body(ctx.req, createSchema.partial());
    let cityId: string | null | undefined;
    if (d.citySlug !== undefined) {
      cityId = d.citySlug ? (await db.city.findUnique({ where: { slug: d.citySlug }, select: { id: true } }))?.id : null;
      assert(cityId !== undefined, 400, "Unknown city.");
    }
    await db.community.update({
      where: { id: c.id },
      data: { name: d.name, description: d.description, category: d.category, kind: d.kind, visibility: d.visibility, ...(cityId !== undefined ? { cityId } : {}) },
    });
    if (m?.role !== "OWNER" && isAdmin) await audit(user.id, "community.update", c.id);
    return ok({ ok: true });
  }
  if (sub === "delete") {
    assert(m?.role === "OWNER" || isAdmin, 403, "Only the owner can delete this community.");
    await db.community.update({ where: { id: c.id }, data: { removed: true } });
    await audit(user.id, "community.delete", c.id);
    return ok({ ok: true });
  }
  return null;
};

async function create(ctx: Ctx) {
  const user = signedIn(ctx);
  assert(user.emailVerifiedAt, 403, "Verify your email address first.");
  await rateLimit(`community-create:${user.id}`, 5, 86400);
  const d = await body(ctx.req, createSchema);
  await assertAllowedText(d.name, d.description);
  let cityId: string | null = null;
  if (d.citySlug) {
    const city = await db.city.findUnique({ where: { slug: d.citySlug }, select: { id: true } });
    assert(city, 400, "Unknown city.");
    cityId = city.id;
  }
  const c = await db.community.create({
    data: {
      slug: slugify(d.name),
      name: d.name,
      description: d.description,
      category: d.category,
      kind: d.kind,
      visibility: d.visibility,
      cityId,
      ownerId: user.id,
      memberCount: 1,
      members: { create: { userId: user.id, role: "OWNER", status: "ACTIVE" } },
    },
  });
  return ok({ id: c.id, slug: c.slug }, 201);
}
