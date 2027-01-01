import { adultOptIn, explicitVisible, isExplicit } from "../adult-content";
import { recordOnce } from "@/lib/analytics/server";
import { allowedGroups, unreadByConversation, visiblePeer } from "../chat-access";
import { assertAllowedText, limitFor } from "../admin-moderation";
// Social layer: profile/me, stories, reactions, shares, videos, networking directory, blocks, saved items and chats.
// Legacy routes (profile/<username>, posts/*, conversations/*) stay in the legacy dispatcher: return null for them.
import { notifyBlock } from "@/lib/slack";
import { z } from "zod";
import { firstStepsDone } from "@/lib/feature-map";
import type { Prisma, User } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError, assert, canRead, canViewProfile, rateLimit, requirePeopleRead } from "@/lib/security";
import { feed } from "@/lib/queries";
import { readMedia } from "@/lib/storage";
import { type Ctx, type Handler, ok, body, signedIn, q, idSchema } from "../http";
import { INTENTS, MUSIC_GENRES } from "../taxonomy";
import { blockedIds, isBlockedPair, notify, notifyOnce, notifyNewMessage, syncConversation, userCardSelect, verified, visibleEvent, socialEventWhere, socialOutingWhere } from "../social-core";
import { REACTION_KINDS, STORY_TTL_MS, storyActive } from "../social-logic";

const tags = (max: number) => z.array(z.string().trim().toLowerCase().min(1).max(40)).max(max).transform((xs) => [...new Set(xs)]);
const profileSchema = z.object({
  bio: z.string().trim().max(1000).optional(),
  headline: z.string().trim().max(120).optional(),
  company: z.string().trim().max(120).optional(),
  profession: z.string().trim().max(120).optional(),
  homeCitySlug: z.string().max(120).nullable().optional(),
  interests: tags(30).optional(),
  musicGenres: z.array(z.enum(MUSIC_GENRES as [string, ...string[]])).max(24).optional(),
  intents: z.array(z.enum(INTENTS.map(([k]) => k) as [string, ...string[]])).max(5).optional(),
  languages: tags(10).optional(),
  showInGoTogether: z.boolean().optional(),
  showAttendance: z.boolean().optional(),
  openToNetworking: z.boolean().optional(),
});

async function readablePost(postId: string, ctx: Ctx) {
  const user = ctx.user;
  const post = await db.post.findUnique({ where: { id: postId }, include: { author: { select: { suspended: true } }, community: { select: { slug: true, visibility: true, removed: true } } } });
  if (!post || post.removed || !post.published || post.author.suspended) throw new HttpError(404, "Post not found.");
  if (user && (await isBlockedPair(user.id, post.authorId))) throw new HttpError(404, "Post not found.");
  assert(!isExplicit(post) || explicitVisible(post, user, adultOptIn(ctx.url)), 403, "Confirm you are 18+ to view this post.");
  if (post.communityId && post.community) {
    const m = user ? await db.communityMember.findUnique({ where: { communityId_userId: { communityId: post.communityId, userId: user.id } } }) : null;
    const ok = user?.role === "ADMIN" || (!post.community.removed && m?.status !== "BANNED" && (post.community.visibility === "PUBLIC" || m?.status === "ACTIVE"));
    if (!ok) throw new HttpError(403, "Join this community to interact with this post.");
    return post;
  }
  if (!(await canRead(post.authorId, post.visibility, user, post.id))) throw new HttpError(403, "Subscribe to interact with this content.");
  return post;
}

/** Where a notification about this post leads: its community page, or the feed. */
const postHref = (post: { community: { slug: string } | null }) => (post.community ? `/communities/${post.community.slug}` : "/home");

async function reactionSummary(postId: string, userId?: string) {
  const groups = await db.like.groupBy({ by: ["kind"], where: { postId }, _count: { _all: true } });
  const mine = userId ? await db.like.findUnique({ where: { postId_userId: { postId, userId } }, select: { kind: true } }) : null;
  const counts = Object.fromEntries(groups.map((g) => [g.kind, g._count._all]));
  return { counts, total: groups.reduce((s, g) => s + g._count._all, 0), mine: mine?.kind ?? null };
}

export const socialHandler: Handler = async (ctx) => {
  switch (ctx.path[0]) {
    case "profile":
      return profile(ctx);
    case "stories":
      return stories(ctx);
    case "social":
      return social(ctx);
    case "blocks":
      return blocks(ctx);
    case "saved":
      return saved(ctx);
    case "chats":
      return chats(ctx);
  }
  return null;
};

// ── profile/me ──
// Everything the city selector needs, so a member's home city can be its default (see shell-widgets.tsx).
const homeCitySelect = { slug: true, name: true, countryCode: true, lat: true, lng: true, timezone: true } as const;
async function profile(ctx: Ctx) {
  if (ctx.path[1] !== "me") return null; // legacy profile/<username>
  if (ctx.path[2] === "first-steps" && ctx.path.length === 3 && ctx.method === "GET") return ok(await firstSteps(signedIn(ctx)));
  if (ctx.path.length > 2) throw new HttpError(404, "Not found.");
  const user = signedIn(ctx);
  if (ctx.method === "POST") {
    const d = await body(ctx.req, profileSchema);
    await assertAllowedText(d.bio, d.headline, d.company, d.profession);
    let homeCityId: string | null | undefined;
    if (d.homeCitySlug !== undefined) {
      homeCityId = d.homeCitySlug ? ((await db.city.findUnique({ where: { slug: d.homeCitySlug }, select: { id: true } }))?.id ?? undefined) : null;
      assert(homeCityId !== undefined, 400, "Unknown city.");
    }
    const { homeCitySlug: _ignored, ...fields } = d;
    void _ignored;
    const data = { ...fields, ...(homeCityId !== undefined ? { homeCityId } : {}) };
    await db.userProfile.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
    // Onboarding: the first time a member saves their preferences (the welcome step). Nothing they chose is sent.
    await recordOnce("onboarding_completed", user.id);
  }
  const p = await db.userProfile.findUnique({ where: { userId: user.id }, include: { homeCity: { select: homeCitySelect } } });
  return ok({
    bio: p?.bio ?? "",
    headline: p?.headline ?? "",
    company: p?.company ?? "",
    profession: p?.profession ?? "",
    homeCity: p?.homeCity ?? null,
    interests: p?.interests ?? [],
    musicGenres: p?.musicGenres ?? [],
    intents: p?.intents ?? [],
    languages: p?.languages ?? [],
    showInGoTogether: p?.showInGoTogether ?? false,
    showAttendance: p?.showAttendance ?? false,
    openToNetworking: p?.openToNetworking ?? false,
  });
}

/** Home's first-steps card: which of the five steps this member has already done (own data only). */
async function firstSteps(user: User) {
  const [p, rsvps, communities, hosted, joined] = await Promise.all([
    db.userProfile.findUnique({ where: { userId: user.id }, select: { homeCityId: true, bio: true } }),
    db.eventRsvp.count({ where: { userId: user.id } }),
    db.communityMember.count({ where: { userId: user.id, status: "ACTIVE" } }),
    db.outing.count({ where: { hostId: user.id } }),
    db.outingMember.count({ where: { userId: user.id, status: { in: ["REQUESTED", "ACCEPTED"] } } }),
  ]);
  return firstStepsDone({ homeCity: !!p?.homeCityId, rsvps, communities, outings: hosted + joined, avatar: !!user.avatarId, bio: !!p?.bio?.trim() });
}

// ── stories ──
const storySelect = {
  id: true,
  authorId: true,
  text: true,
  background: true,
  mediaId: true,
  media: { select: { mime: true } },
  expiresAt: true,
  createdAt: true,
} satisfies Prisma.StorySelect;

async function storyVisible(story: { authorId: string; expiresAt: Date }, user: User | null) {
  if (!storyActive(story)) return false;
  if (user?.id === story.authorId || user?.role === "ADMIN") return true;
  if (!user) return false;
  if (await isBlockedPair(user.id, story.authorId)) return false;
  // Stories are shared with followers (and anyone allowed to view the author's profile).
  const follows = await db.follow.findUnique({ where: { followerId_followedId: { followerId: user.id, followedId: story.authorId } } });
  return !!follows && (await canViewProfile(story.authorId, user));
}

async function stories(ctx: Ctx) {
  const [, id, sub] = ctx.path;
  const user = signedIn(ctx);
  const now = new Date();
  if (!id && ctx.method === "GET") {
    const rows = await db.story.findMany({
      where: {
        expiresAt: { gt: now }, author: visiblePeer(user.id),
        OR: [{ authorId: user.id }, { author: {
          followers: { some: { followerId: user.id } },
          ...(user.role !== "ADMIN" && { OR: [
            { settings: { is: null } }, { settings: { is: { privateProfile: false } } },
            { audience: { some: { subscriberId: user.id, status: { in: ["ACTIVE", "CANCELED"] }, currentPeriodEnd: { gt: now } } } },
          ] }),
        } }],
      },
      select: { ...storySelect, author: { select: userCardSelect }, views: { where: { userId: user.id }, select: { id: true } } },
      orderBy: { createdAt: "asc" },
      take: 300,
    });
    const groups = new Map<string, { author: (typeof rows)[number]["author"]; stories: unknown[]; unseen: number; isMe: boolean }>();
    for (const s of rows) {
      const g = groups.get(s.authorId) ?? { author: s.author, stories: [], unseen: 0, isMe: s.authorId === user.id };
      const seen = s.views.length > 0 || s.authorId === user.id;
      g.stories.push({ id: s.id, text: s.text, background: s.background, hasMedia: !!s.mediaId, mime: s.media?.mime ?? null, expiresAt: s.expiresAt, createdAt: s.createdAt, seen });
      if (!seen) g.unseen++;
      groups.set(s.authorId, g);
    }
    const list = [...groups.values()].sort((a, b) => Number(b.isMe) - Number(a.isMe) || Number(b.unseen > 0) - Number(a.unseen > 0));
    return ok({ items: list });
  }
  if (!id && ctx.method === "POST") {
    verified(ctx);
    await rateLimit(`story:${user.id}`, 30, 86400);
    const d = await body(
      ctx.req,
      z.object({
        text: z.string().trim().max(500).default(""),
        background: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#e4004f"),
        mediaId: idSchema.optional().nullable(),
      }),
    );
    assert(d.text || d.mediaId, 400, "Add text or a photo/video.");
    await assertAllowedText(d.text);
    if (d.mediaId) {
      const m = await db.media.findFirst({ where: { id: d.mediaId, ownerId: user.id, purpose: { in: ["post", "message"] } } });
      assert(m, 400, "Upload the photo or video first.");
    }
    const s = await db.story.create({ data: { authorId: user.id, text: d.text, background: d.background, mediaId: d.mediaId ?? null, expiresAt: new Date(Date.now() + STORY_TTL_MS) } });
    return ok({ id: s.id, expiresAt: s.expiresAt }, 201);
  }
  const story = await db.story.findUnique({ where: { id: id! }, select: { ...storySelect, author: { select: userCardSelect } } });
  if (!story || !(await storyVisible(story, user))) throw new HttpError(404, "Story not found or expired.");
  if (ctx.method === "GET" && sub === "media") {
    assert(story.mediaId, 404, "No media.");
    // Authorized above; read on behalf of the owner because legacy readMedia() does not know about stories.
    const owner = await db.user.findUniqueOrThrow({ where: { id: story.authorId } });
    const { buffer, mime } = await readMedia(story.mediaId, owner);
    return new Response(new Uint8Array(buffer), { headers: { "Content-Type": mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  }
  if (ctx.method === "GET" && sub === "viewers") {
    assert(story.authorId === user.id, 403, "Only the author can see viewers.");
    const views = await db.storyView.findMany({ where: { storyId: story.id, user: visiblePeer(user.id) }, include: { user: { select: userCardSelect } }, orderBy: { createdAt: "desc" }, take: 500 });
    return ok({ items: views.map((v) => ({ user: v.user, at: v.createdAt })) });
  }
  if (ctx.method === "POST" && sub === "view") {
    if (story.authorId !== user.id) await db.storyView.upsert({ where: { storyId_userId: { storyId: story.id, userId: user.id } }, create: { storyId: story.id, userId: user.id }, update: {} });
    return ok({ ok: true });
  }
  if (ctx.method === "POST" && sub === "delete") {
    assert(story.authorId === user.id || user.role === "ADMIN", 403, "You cannot delete this story.");
    await db.story.update({ where: { id: story.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    return ok({ ok: true });
  }
  return null;
}

// ── social/* ──
async function social(ctx: Ctx) {
  const [, a, b] = ctx.path;
  if (a === "react" && ctx.method === "POST") {
    const user = verified(ctx);
    const d = await body(ctx.req, z.object({ postId: idSchema, kind: z.enum(REACTION_KINDS).nullable() }));
    const post = await readablePost(d.postId, ctx);
    await rateLimit(`react:${user.id}`, 300, 3600);
    const where = { postId_userId: { postId: post.id, userId: user.id } };
    if (d.kind === null) await db.like.deleteMany({ where: { postId: post.id, userId: user.id } });
    else {
      const added = await db.like.createMany({ data: [{ ...where.postId_userId, kind: d.kind }], skipDuplicates: true });
      if (!added.count) await db.like.updateMany({ where: where.postId_userId, data: { kind: d.kind } });
      if (added.count && post.authorId !== user.id) await notifyOnce(post.authorId, "like", `${user.name} reacted to your post.`, postHref(post), undefined, user.id);
    }
    return ok(await reactionSummary(post.id, user.id));
  }
  if (a === "reactions" && b && ctx.method === "GET") {
    const post = await readablePost(b, ctx);
    return ok(await reactionSummary(post.id, ctx.user?.id));
  }
  if (a === "comments" && b) {
    // Comments that respect community membership as well as canRead() (legacy comments/* only knows canRead).
    if (ctx.method === "GET") {
      const post = await readablePost(b, ctx);
      const blocked = await blockedIds(ctx.user?.id);
      const rows = await db.comment.findMany({ where: { postId: post.id, authorId: { notIn: [...blocked] }, author: { suspended: false } }, include: { author: { select: userCardSelect } }, orderBy: { createdAt: "asc" }, take: 200 });
      return ok({ items: rows.map((c) => ({ id: c.id, body: c.body, author: c.author, createdAt: c.createdAt })) });
    }
    const user = verified(ctx);
    const post = await readablePost(b, ctx);
    const d = await body(ctx.req, z.object({ body: z.string().trim().min(1).max(1000) }));
    await rateLimit(`comment:${user.id}`, 120, 3600);
    await assertAllowedText(d.body);
    const c = await db.comment.create({ data: { postId: post.id, authorId: user.id, body: d.body } });
    if (post.authorId !== user.id) await notify(post.authorId, "comment", `${user.name} commented on your post.`, postHref(post));
    return ok({ id: c.id }, 201);
  }
  if (a === "reactors" && b && ctx.method === "GET") {
    const post = await readablePost(b, ctx);
    const blocked = await blockedIds(ctx.user?.id);
    const rows = await db.like.findMany({ where: { postId: post.id, userId: { notIn: [...blocked] }, user: { suspended: false } }, include: { user: { select: userCardSelect } }, orderBy: { createdAt: "desc" }, take: 200 });
    return ok({ items: rows.map((r) => ({ user: r.user, kind: r.kind })) });
  }
  if (a === "share" && ctx.method === "POST") {
    const user = verified(ctx);
    const d = await body(ctx.req, z.object({ postId: idSchema, body: z.string().trim().max(2000).default("") }));
    await assertAllowedText(d.body);
    const post = await readablePost(d.postId, ctx);
    await rateLimit(`share:${user.id}`, 60, 3600);
    // The share itself is public text; the shared content keeps its own access rules when rendered.
    const p = await db.post.create({ data: { authorId: user.id, body: d.body, preview: d.body.slice(0, 280), visibility: "PUBLIC", published: true, consentConfirmed: true, sharedPostId: post.id } });
    if (post.authorId !== user.id) await notify(post.authorId, "share", `${user.name} shared your post.`, `/home`);
    return ok({ id: p.id }, 201);
  }
  if (a === "post" && b && ctx.method === "GET") {
    const p = await db.post.findUnique({ where: { id: b }, include: { author: { select: { ...userCardSelect, suspended: true } } } });
    if (!p || p.removed || !p.published || p.author.suspended) throw new HttpError(404, "Post not found.");
    if (ctx.user && (await isBlockedPair(ctx.user.id, p.authorId))) throw new HttpError(404, "Post not found.");
    const own = await canAccess(p.id, ctx);
    if (!own && p.communityId) throw new HttpError(404, "Post not found.");
    let shared = null;
    if (own && p.sharedPostId) {
      const s = await db.post.findUnique({ where: { id: p.sharedPostId }, include: { author: { select: userCardSelect }, media: { include: { media: { select: { id: true, mime: true } } } } } });
      if (s && !s.removed && s.published) {
        const access = await canAccess(s.id, ctx);
        // A private preview can contain the post itself.
        if (access) shared = { id: s.id, author: s.author, preview: s.preview, body: access ? s.body : null, media: access ? s.media.map((m) => m.media) : [], locked: !access };
      }
    }
    return ok({ id: p.id, author: { ...p.author, suspended: undefined }, body: own ? p.body : null, preview: p.preview, locked: !own, createdAt: p.createdAt, shared, reactions: own ? await reactionSummary(p.id, ctx.user?.id) : null });
  }
  if (a === "videos" && ctx.method === "GET") {
    const user = signedIn(ctx);
    const blocked = await blockedIds(user.id);
    const items: Awaited<ReturnType<typeof feed>>["items"] = [];
    let cursor = q(ctx, "cursor");
    let next: string | null | undefined = null;
    for (let i = 0; i < 5 && items.length < 6; i++) {
      const page = await feed(user, { media: true, cursor });
      for (const it of page.items)
        if (!it.locked && it.media.some((m) => m.mime.startsWith("video/")) && !blocked.has(it.author.id)) items.push(it);
      next = page.nextCursor;
      if (!next) break;
      cursor = next;
    }
    return ok({ items, nextCursor: next ?? null });
  }
  if (a === "people" && ctx.method === "GET") {
    // Professional directory: only people who opted in with openToNetworking. City-level location only.
    const user = signedIn(ctx);
    await requirePeopleRead(user.id);
    const blocked = await blockedIds(user.id);
    const where: Prisma.UserProfileWhereInput = { openToNetworking: true, user: { suspended: false }, userId: { notIn: [...blocked, user.id] } };
    const profession = q(ctx, "profession");
    if (profession) where.profession = { contains: profession, mode: "insensitive" };
    const company = q(ctx, "company");
    if (company) where.company = { contains: company, mode: "insensitive" };
    const city = q(ctx, "city");
    if (city) where.homeCity = { slug: city };
    const interest = q(ctx, "interest");
    if (interest) where.interests = { has: interest.toLowerCase() };
    // One search box: a job, a company, an interest or a name.
    const search = q(ctx, "q", 80)?.trim();
    if (search) {
      const contains = { contains: search, mode: "insensitive" as const };
      where.OR = [{ profession: contains }, { company: contains }, { headline: contains }, { interests: { has: search.toLowerCase() } }, { user: { name: contains } }];
    }
    const rows = await db.userProfile.findMany({ where, include: { user: { select: userCardSelect }, homeCity: { select: { name: true, slug: true } } }, orderBy: { updatedAt: "desc" }, take: 60 });
    return ok({ items: rows.map((r) => ({ user: r.user, headline: r.headline, profession: r.profession, company: r.company, city: r.homeCity, interests: r.interests.slice(0, 8) })) });
  }
  return null;
}

async function canAccess(postId: string, ctx: Ctx) {
  try {
    await readablePost(postId, ctx);
    return true;
  } catch (error) {
    if (error instanceof HttpError && [403, 404].includes(error.status)) return false;
    throw error;
  }
}

// ── blocks ──
async function blocks(ctx: Ctx) {
  if (ctx.path.length > 1) return null;
  const user = signedIn(ctx);
  if (ctx.method === "POST") {
    const d = await body(ctx.req, z.object({ username: z.string().trim().toLowerCase().min(1).max(40), action: z.enum(["block", "unblock"]) }));
    const target = await db.user.findUnique({ where: { username: d.username } });
    assert(target && target.id !== user.id, 404, "User not found.");
    if (d.action === "block") {
      await db.userBlock.upsert({ where: { blockerId_blockedId: { blockerId: user.id, blockedId: target.id } }, create: { blockerId: user.id, blockedId: target.id }, update: {} });
      notifyBlock();
      // Leave each other's outings: remove the blocked person from outings the blocker hosts and vice versa.
      for (const [host, member] of [[user.id, target.id], [target.id, user.id]])
        await db.outingMember.updateMany({ where: { userId: member, outing: { hostId: host }, status: { in: ["ACCEPTED", "REQUESTED", "INVITED"] } }, data: { status: "REMOVED" } });
      await db.follow.deleteMany({ where: { OR: [{ followerId: user.id, followedId: target.id }, { followerId: target.id, followedId: user.id }] } });
    } else await db.userBlock.deleteMany({ where: { blockerId: user.id, blockedId: target.id } });
    return ok({ blocked: d.action === "block" });
  }
  const rows = await db.userBlock.findMany({ where: { blockerId: user.id }, include: { blocked: { select: userCardSelect } }, orderBy: { createdAt: "desc" } });
  return ok({ items: rows.map((r) => ({ user: r.blocked, since: r.createdAt })) });
}

// ── saved ──
const SAVED_TYPES = ["EVENT", "VENUE", "COMMUNITY", "OUTING"] as const;
async function saved(ctx: Ctx) {
  const user = signedIn(ctx);
  if (ctx.path[1] === "toggle" && ctx.method === "POST") {
    const d = await body(ctx.req, z.object({ targetType: z.enum(SAVED_TYPES), targetId: idSchema, saved: z.boolean().optional() }));
    const exists =
      d.targetType === "EVENT"
        ? !!(await visibleEvent(d.targetId, user))
        : d.targetType === "VENUE"
          ? !!(await db.venue.findFirst({ where: { id: d.targetId, status: "ACTIVE" }, select: { id: true } }))
          : d.targetType === "COMMUNITY"
            ? !!(await db.community.findFirst({ where: { id: d.targetId, removed: false, members: { none: { userId: user.id, status: "BANNED" } } }, select: { id: true } }))
            : !!(await db.outing.findFirst({ where: { id: d.targetId, ...socialOutingWhere(user) }, select: { id: true } }));
    assert(exists, 404, "Item not found.");
    const where = { userId_targetType_targetId: { userId: user.id, targetType: d.targetType, targetId: d.targetId } };
    const old = d.saved === undefined ? await db.savedItem.findUnique({ where }) : null;
    // `saved` sets the state instead of toggling (the sign-up gate repeats a save after sign-in idempotently).
    const saved = d.saved ?? !old;
    const key = where.userId_targetType_targetId;
    if (saved) await db.savedItem.createMany({ data: [key], skipDuplicates: true });
    else await db.savedItem.deleteMany({ where: key });
    return ok({ saved });
  }
  if (ctx.path[1] === "status" && ctx.method === "GET") {
    const type = z.enum(SAVED_TYPES).parse(q(ctx, "targetType"));
    const targetId = idSchema.parse(q(ctx, "targetId"));
    const row = await db.savedItem.findUnique({ where: { userId_targetType_targetId: { userId: user.id, targetType: type, targetId } }, select: { id: true } });
    return ok({ saved: !!row });
  }
  if (ctx.path.length > 1 || ctx.method !== "GET") return null;
  const rows = await db.savedItem.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 300 });
  const ids = (t: string) => rows.filter((r) => r.targetType === t).map((r) => r.targetId);
  const [events, venues, communities, outings] = await Promise.all([
    db.event.findMany({ where: { id: { in: ids("EVENT") }, ...socialEventWhere(user) }, select: { id: true, slug: true, title: true, startsAt: true, timezone: true, venueName: true, imageUrl: true, category: true, visibility: true, status: true, createdById: true, city: { select: { name: true } } } }),
    db.venue.findMany({ where: { id: { in: ids("VENUE") }, status: "ACTIVE" }, select: { id: true, slug: true, name: true, category: true, imageUrl: true, city: { select: { name: true } } } }),
    db.community.findMany({ where: { id: { in: ids("COMMUNITY") }, removed: false, members: { none: { userId: user.id, status: "BANNED" } } }, select: { id: true, slug: true, name: true, category: true, memberCount: true } }),
    db.outing.findMany({ where: { id: { in: ids("OUTING") }, ...socialOutingWhere(user) }, select: { id: true, title: true, startsAt: true, status: true, kind: true, city: { select: { name: true, timezone: true } } } }),
  ]);
  const visibleEvents = events.map(e => ({ ...e, createdById: undefined }));
  const bookmarks = await db.bookmark.count({ where: { userId: user.id } });
  return ok({ events: visibleEvents, venues, communities, outings, bookmarks });
}

// ── chats ──
async function participant(conversationId: string, userId: string) {
  const p = await db.conversationParticipant.findUnique({ where: { conversationId_userId: { conversationId, userId } }, include: { conversation: true } });
  if (!p || !(await allowedGroups(userId, [p.conversation])).has(conversationId)) throw new HttpError(404, "Chat not found.");
  return p;
}
const chatHref = (c: { kind: string; contextId: string | null }) => (c.kind === "OUTING" && c.contextId ? `/outings/${c.contextId}` : null);

async function chats(ctx: Ctx) {
  const [, a, b, c] = ctx.path;
  const user = signedIn(ctx);
  if (!a && ctx.method === "GET") {
    const parts = await db.conversationParticipant.findMany({
      where: { userId: user.id, conversation: { kind: { in: ["OUTING", "EVENT", "COMMUNITY", "GROUP"] } } },
      include: {
        conversation: {
          include: {
            messages: { where: { sender: visiblePeer(user.id) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, include: { sender: { select: userCardSelect } } },
            _count: { select: { participants: true } },
          },
        },
      },
      orderBy: { conversation: { updatedAt: "desc" } },
      take: 100,
    });
    const allowed = await allowedGroups(user.id, parts.map(p => p.conversation));
    const visible = parts.filter(p => allowed.has(p.conversationId));
    const counts = await unreadByConversation(user.id, visible);
    const items = visible.map((p) => ({
        id: p.conversationId,
        kind: p.conversation.kind,
        title: p.conversation.title,
        contextId: p.conversation.contextId,
        link: chatHref(p.conversation),
        members: p.conversation._count.participants,
        last: p.conversation.messages[0] ? { body: p.conversation.messages[0].deletedAt ? "Message deleted" : p.conversation.messages[0].body, at: p.conversation.messages[0].createdAt, sender: p.conversation.messages[0].sender } : null,
        unread: counts.get(p.conversationId) ?? 0,
        updatedAt: p.conversation.updatedAt,
      }));
    return ok({ items });
  }
  if (a === "event" && b && c === "join" && ctx.method === "POST") {
    const ev = await visibleEvent(b, user);
    assert(ev, 404, "Event not found.");
    const rsvp = await db.eventRsvp.findUnique({ where: { eventId_userId: { eventId: ev.id, userId: user.id } } });
    assert(rsvp?.status === "GOING", 403, "RSVP as going to join the event chat.");
    const conversationId = await syncConversation({ kind: "EVENT", contextId: ev.id, title: ev.title, userIds: [user.id], exact: false });
    return ok({ conversationId });
  }
  if (!a) return null;
  const p = await participant(a, user.id);
  if (b === "messages" && ctx.method === "GET") {
    const cursor = q(ctx, "cursor");
    let before: Prisma.MessageWhereInput = {};
    if (cursor) {
      const m = await db.message.findFirst({ where: { id: cursor, conversationId: a } });
      assert(m, 400, "Invalid page cursor.");
      before = { OR: [{ createdAt: { lt: m.createdAt } }, { createdAt: m.createdAt, id: { lt: m.id } }] };
    }
    const since = q(ctx, "after");
    const after = since ? await db.message.findFirst({ where: { id: since, conversationId: a } }) : null;
    assert(!since || (after && !cursor), 400, "Invalid chat cursor.");
    const rows = await db.message.findMany({
      where: { conversationId: a, sender: visiblePeer(user.id), ...(after ? { OR: [{ createdAt: { gt: after.createdAt } }, { createdAt: after.createdAt, id: { gt: after.id } }] } : before) },
      include: { sender: { select: userCardSelect } },
      orderBy: [{ createdAt: after ? "asc" : "desc" }, { id: after ? "asc" : "desc" }],
      take: 51,
    });
    const more = !after && rows.length > 50;
    const shown = (after ? rows : rows.slice(0, 50).reverse()).map((m) => ({ id: m.id, body: m.deletedAt ? "" : m.body, deleted: !!m.deletedAt, at: m.createdAt, sender: m.sender, mine: m.senderId === user.id }));
    const members = await db.conversationParticipant.count({ where: { conversationId: a } });
    return ok({
      conversation: { id: a, kind: p.conversation.kind, title: p.conversation.title, link: chatHref(p.conversation), members },
      items: shown,
      nextCursor: more ? shown[0]?.id : null,
    });
  }
  if (b === "messages" && ctx.method === "POST") {
    const d = await body(ctx.req, z.object({ body: z.string().trim().min(1).max(2000) }));
    await limitFor("message", user.id);
    const m = await db.message.create({ data: { conversationId: a, senderId: user.id, body: d.body } });
    await db.conversation.update({ where: { id: a }, data: { updatedAt: new Date() } });
    await db.conversationParticipant.update({ where: { id: p.id }, data: { lastReadAt: new Date() } });
    await notifyNewMessage(a, user.id, user.name, p.conversation.title);
    return ok({ id: m.id, at: m.createdAt }, 201);
  }
  if (b === "read" && ctx.method === "POST") {
    await db.conversationParticipant.update({ where: { id: p.id }, data: { lastReadAt: new Date() } });
    return ok({ ok: true });
  }
  if (b === "leave" && ctx.method === "POST") {
    assert(p.conversation.kind === "EVENT", 400, "Leave the outing or community to leave this chat.");
    await db.conversationParticipant.delete({ where: { id: p.id } });
    return ok({ ok: true });
  }
  return null;
}
