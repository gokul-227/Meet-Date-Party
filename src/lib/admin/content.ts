// Content moderation beyond admin-v2: posts, comments, outings, event delete, creator approvals, blocks.
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { type Actor, audited, ci, paged, paging } from "./core";

export const listFilter = z.object({
  q: z.string().max(100).optional(),
  status: z.string().max(30).optional(),
  page: z.coerce.number().optional(),
  take: z.coerce.number().optional(),
});
type F = z.infer<typeof listFilter>;
const by = { select: { id: true, username: true, name: true } } as const;

export async function listPosts(f: F) {
  const p = paging(f);
  const where: Prisma.PostWhereInput = {
    removed: f.status === "removed" ? true : f.status === "live" ? false : undefined,
    OR: f.q ? [{ id: f.q }, { body: ci(f.q) }, { author: { username: ci(f.q) } }] : undefined,
  };
  const [rows, total] = await Promise.all([
    db.post.findMany({ where, orderBy: { createdAt: "desc" }, take: p.take, skip: p.skip, select: { id: true, body: true, visibility: true, removed: true, published: true, createdAt: true, author: by, community: { select: { name: true } }, _count: { select: { comments: true, likes: true, reports: true } } } }),
    db.post.count({ where }),
  ]);
  return paged(rows.map((r) => ({ ...r, body: r.body.slice(0, 280) })), total, p);
}

export async function setPostRemoved(actor: Actor, id: string, removed: boolean, reason = "", via = "console") {
  const post = await db.post.findUnique({ where: { id }, select: { id: true } });
  if (!post) throw new HttpError(404, "Post not found.");
  await audited(actor, removed ? "admin.post.remove" : "admin.post.restore", id, via, (tx) => tx.post.update({ where: { id }, data: { removed } }), reason);
  return { ok: true };
}

export async function listComments(f: F) {
  const p = paging(f);
  const where: Prisma.CommentWhereInput = { OR: f.q ? [{ id: f.q }, { body: ci(f.q) }, { author: { username: ci(f.q) } }] : undefined };
  const [rows, total] = await Promise.all([
    db.comment.findMany({ where, orderBy: { createdAt: "desc" }, take: p.take, skip: p.skip, select: { id: true, body: true, postId: true, createdAt: true, author: by, post: { select: { body: true, author: { select: { username: true } } } } } }),
    db.comment.count({ where }),
  ]);
  return paged(rows, total, p);
}

export async function deleteComment(actor: Actor, id: string, reason = "", via = "console") {
  const c = await db.comment.findUnique({ where: { id }, select: { id: true, body: true, authorId: true } });
  if (!c) throw new HttpError(404, "Comment not found.");
  await audited(actor, "admin.comment.delete", id, via, (tx) => tx.comment.delete({ where: { id } }), `by ${c.authorId}: "${c.body.slice(0, 120)}" ${reason}`.trim());
  return { ok: true };
}

export async function listOutings(f: F) {
  const p = paging(f);
  const where: Prisma.OutingWhereInput = {
    status: f.status ? (f.status as Prisma.OutingWhereInput["status"]) : undefined,
    OR: f.q ? [{ id: f.q }, { title: ci(f.q) }, { host: { username: ci(f.q) } }] : undefined,
  };
  const [rows, total] = await Promise.all([
    db.outing.findMany({ where, orderBy: { startsAt: "desc" }, take: p.take, skip: p.skip, select: { id: true, title: true, kind: true, status: true, startsAt: true, maxSize: true, host: by, city: { select: { name: true } }, _count: { select: { members: true } } } }),
    db.outing.count({ where }),
  ]);
  return paged(rows, total, p);
}

export async function cancelOuting(actor: Actor, id: string, reason = "", via = "console") {
  const o = await db.outing.findUnique({ where: { id }, select: { id: true, title: true } });
  if (!o) throw new HttpError(404, "Outing not found.");
  await audited(actor, "admin.outing.cancel", id, via, (tx) => tx.outing.update({ where: { id }, data: { status: "CANCELED" } }), `${o.title} ${reason}`.trim());
  return { ok: true };
}

export async function deleteEvent(actor: Actor, id: string, reason = "", via = "console") {
  const ev = await db.event.findUnique({ where: { id }, select: { id: true, title: true } });
  if (!ev) throw new HttpError(404, "Event not found.");
  await audited(actor, "admin.event.delete", id, via, async (tx) => {
    await tx.savedItem.deleteMany({ where: { targetType: "EVENT", targetId: ev.id } });
    await tx.sourceRecord.deleteMany({ where: { entityType: "EVENT", entityId: ev.id } });
    await tx.event.delete({ where: { id: ev.id } });
  }, `${ev.title} ${reason}`.trim());
  return { ok: true };
}

export const FEATURED_COMMUNITIES = "communities.featured";

export async function featuredCommunities(): Promise<string[]> {
  const s = await db.platformSetting.findUnique({ where: { key: FEATURED_COMMUNITIES } });
  return Array.isArray(s?.value) ? (s.value as string[]) : [];
}

/** Featured communities are an allow-listed id list in PlatformSetting `communities.featured`. */
export async function setCommunityFeatured(actor: Actor, id: string, featured: boolean, reason = "", via = "console") {
  const c = await db.community.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!c) throw new HttpError(404, "Community not found.");
  const cur = new Set(await featuredCommunities());
  if (featured) cur.add(id);
  else cur.delete(id);
  const value = [...cur].slice(0, 100);
  await audited(actor, featured ? "admin.community.feature" : "admin.community.unfeature", id, via, (tx) => tx.platformSetting.upsert({ where: { key: FEATURED_COMMUNITIES }, create: { key: FEATURED_COMMUNITIES, value, updatedBy: actor.id }, update: { value, updatedBy: actor.id } }), `${c.name} ${reason}`.trim());
  return { ok: true };
}

/** Official communities are owned by the official account (src/lib/official.ts); the previous owner is kept in the audit row. */
export async function makeCommunityOfficial(actor: Actor, id: string, reason = "", via = "console") {
  const { OFFICIAL_USERNAME } = await import("@/lib/official");
  const [c, official] = await Promise.all([
    db.community.findUnique({ where: { id }, select: { id: true, name: true, ownerId: true } }),
    db.user.findUnique({ where: { username: OFFICIAL_USERNAME }, select: { id: true } }),
  ]);
  if (!c) throw new HttpError(404, "Community not found.");
  if (!official) throw new HttpError(409, "The official account does not exist yet.");
  if (c.ownerId === official.id) return { ok: true, unchanged: true };
  await audited(actor, "admin.community.official", id, via, (tx) => tx.community.update({ where: { id }, data: { ownerId: official.id } }), `${c.name}: owner ${c.ownerId} → official ${reason}`.trim());
  return { ok: true };
}

export async function listCommunities(f: F) {
  const p = paging(f);
  const where: Prisma.CommunityWhereInput = {
    removed: f.status === "hidden" ? true : f.status === "live" ? false : undefined,
    OR: f.q ? [{ id: f.q }, { name: ci(f.q) }, { slug: ci(f.q) }] : undefined,
  };
  const [rows, total, featured] = await Promise.all([
    db.community.findMany({ where, orderBy: { memberCount: "desc" }, take: p.take, skip: p.skip, select: { id: true, slug: true, name: true, category: true, kind: true, memberCount: true, removed: true, createdAt: true, owner: by, city: { select: { name: true } } } }),
    db.community.count({ where }),
    featuredCommunities(),
  ]);
  const { isOfficial } = await import("@/lib/official");
  return paged(rows.map((r) => ({ ...r, official: isOfficial(r.owner), featured: featured.includes(r.id) })), total, p);
}

export async function setCommunityRemoved(actor: Actor, id: string, removed: boolean, reason = "", via = "console") {
  const c = await db.community.findUnique({ where: { id }, select: { name: true } });
  if (!c) throw new HttpError(404, "Community not found.");
  await audited(actor, removed ? "admin.community.remove" : "admin.community.restore", id, via, (tx) => tx.community.update({ where: { id }, data: { removed } }), `${c.name} ${reason}`.trim());
  return { ok: true };
}

// ── creators: approval before posting ──
export async function listCreators(f: F) {
  const p = paging(f);
  const where: Prisma.CreatorProfileWhereInput = {
    verification: (f.status as Prisma.CreatorProfileWhereInput["verification"]) || undefined,
    user: f.q ? { OR: [{ username: ci(f.q) }, { email: ci(f.q) }, { name: ci(f.q) }] } : undefined,
  };
  const [rows, total] = await Promise.all([
    db.creatorProfile.findMany({ where, orderBy: { updatedAt: "desc" }, take: p.take, skip: p.skip, select: { id: true, verification: true, verificationNote: true, category: true, bio: true, createdAt: true, updatedAt: true, user: { select: { id: true, username: true, name: true, email: true, role: true } } } }),
    db.creatorProfile.count({ where }),
  ]);
  return paged(rows, total, p);
}

export async function decideCreator(actor: Actor, userId: string, approve: boolean, note: string, via = "console") {
  const c = await db.creatorProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!c) throw new HttpError(404, "Creator profile not found.");
  await audited(actor, approve ? "admin.creator.approve" : "admin.creator.reject", userId, via, (tx) => tx.creatorProfile.update({ where: { userId }, data: { verification: approve ? "APPROVED" : "REJECTED", verificationNote: note } }), note);
  await db.notification.create({ data: { userId, type: "creator", text: approve ? "Your creator account is approved. You can post now." : `Your creator application was not approved. ${note}`.trim(), href: "/creator/settings" } }).catch(() => {});
  return { ok: true };
}

// ── blocks ──
export async function listBlocks(f: F) {
  const p = paging(f);
  const where: Prisma.UserBlockWhereInput = f.q ? { OR: [{ blocker: { username: ci(f.q) } }, { blocked: { username: ci(f.q) } }] } : {};
  const [rows, total] = await Promise.all([
    db.userBlock.findMany({ where, orderBy: { createdAt: "desc" }, take: p.take, skip: p.skip, select: { id: true, createdAt: true, blocker: by, blocked: by } }),
    db.userBlock.count({ where }),
  ]);
  return paged(rows, total, p);
}

export async function removeBlock(actor: Actor, id: string, reason = "", via = "console") {
  const b = await db.userBlock.findUnique({ where: { id }, select: { blockerId: true, blockedId: true } });
  if (!b) throw new HttpError(404, "Block not found.");
  await audited(actor, "admin.block.remove", id, via, (tx) => tx.userBlock.delete({ where: { id } }), `${b.blockerId} → ${b.blockedId} ${reason}`.trim());
  return { ok: true };
}
