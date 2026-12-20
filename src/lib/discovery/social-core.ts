// Shared database helpers for the social, outings and communities handlers.
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import type { Ctx } from "./http";
import { signedIn } from "./http";
import { shouldNotify } from "./social-logic";

export const userCardSelect = { id: true, name: true, username: true, avatarId: true } as const;

export function verified(ctx: Ctx): User {
  const u = signedIn(ctx);
  if (!u.emailVerifiedAt) throw new HttpError(403, "Verify your email address first.");
  return u;
}

/** Every user id that blocked, or was blocked by, `userId`. */
export async function blockedIds(userId: string | null | undefined): Promise<Set<string>> {
  if (!userId) return new Set();
  const rows = await db.userBlock.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return new Set(rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId)));
}
export async function isBlockedPair(a: string, b: string) {
  return !!(await db.userBlock.findFirst({
    where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] },
    select: { id: true },
  }));
}

export async function notify(userId: string, type: string, text: string, href: string) {
  await db.notification.create({ data: { userId, type, text, href } });
}

/**
 * Makes a context conversation (OUTING, EVENT, COMMUNITY) contain exactly `userIds` (when `exact`),
 * or at least them. Returns the conversation id.
 */
export async function syncConversation(opts: {
  id?: string | null;
  kind: "OUTING" | "EVENT" | "COMMUNITY";
  contextId: string;
  title: string;
  userIds: string[];
  exact: boolean;
}) {
  let conv = opts.id ? await db.conversation.findUnique({ where: { id: opts.id } }) : null;
  if (!conv) conv = await db.conversation.findFirst({ where: { kind: opts.kind, contextId: opts.contextId } });
  if (!conv)
    conv = await db.conversation.create({
      data: { kind: opts.kind, contextType: opts.kind, contextId: opts.contextId, title: opts.title.slice(0, 120) },
    });
  const existing = await db.conversationParticipant.findMany({ where: { conversationId: conv.id }, select: { userId: true } });
  const have = new Set(existing.map((p) => p.userId));
  const want = new Set(opts.userIds);
  const add = [...want].filter((u) => !have.has(u));
  if (add.length)
    await db.conversationParticipant.createMany({
      data: add.map((userId) => ({ conversationId: conv.id, userId })),
      skipDuplicates: true,
    });
  if (opts.exact) {
    const remove = [...have].filter((u) => !want.has(u));
    if (remove.length) await db.conversationParticipant.deleteMany({ where: { conversationId: conv.id, userId: { in: remove } } });
  }
  return conv.id;
}

/** Notifies other participants of a new message, at most once per conversation per 5 minutes each. */
export async function notifyNewMessage(conversationId: string, senderId: string, senderName: string, title: string) {
  const href = `/chats/${conversationId}`;
  const others = await db.conversationParticipant.findMany({
    where: { conversationId, userId: { not: senderId } },
    select: { userId: true },
  });
  const blocked = await blockedIds(senderId);
  for (const { userId } of others) {
    if (blocked.has(userId)) continue;
    const last = await db.notification.findFirst({
      where: { userId, type: "chat", href },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    if (shouldNotify(last?.createdAt ?? null))
      await notify(userId, "chat", `${senderName} sent a message in ${title || "a chat"}.`, href);
  }
}

export async function profileFor(userId: string) {
  return db.userProfile.findUnique({ where: { userId } });
}
export const emptyProfile = { interests: [] as string[], musicGenres: [] as string[], intents: [] as string[], homeCityId: null as string | null };

/** Event visibility (ADR-005): private events only for creator, invitees, RSVPs and admins. Returns null if hidden. */
export async function visibleEvent(eventId: string, user: User | null) {
  const ev = await db.event.findUnique({
    where: { id: eventId },
    select: { id: true, title: true, slug: true, startsAt: true, cityId: true, visibility: true, status: true, createdById: true, isAdult: true, venueName: true, timezone: true, city: { select: { slug: true, name: true } } },
  });
  if (!ev) return null;
  if (user?.role === "ADMIN" || (user && ev.createdById === user.id)) return ev;
  if (ev.status !== "PUBLISHED") return null;
  if (ev.isAdult && !user) return null;
  if (ev.visibility !== "PRIVATE") return ev;
  if (!user) return null;
  const [inv, rsvp] = await Promise.all([
    db.eventInvite.findUnique({ where: { eventId_userId: { eventId, userId: user.id } } }),
    db.eventRsvp.findUnique({ where: { eventId_userId: { eventId, userId: user.id } } }),
  ]);
  return inv || rsvp ? ev : null;
}
