// Shared database helpers for the social, outings and communities handlers.
import type { Prisma, User } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import type { Ctx } from "./http";
import { signedIn } from "./http";
import { visiblePeer } from "./chat-access";
import { MESSAGE_NOTIFY_WINDOW_MS } from "./social-logic";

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
export async function isBlockedPair(a: string, b: string, tx: Prisma.TransactionClient = db) {
  return !!(await tx.userBlock.findFirst({
    where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] },
    select: { id: true },
  }));
}

export async function notify(userId: string, type: string, text: string, href: string) {
  await db.notification.create({ data: { userId, type, text, href } });
}

/**
 * Like/follow/reaction notifications are sent once per day for the same text: toggling a like or a follow on and
 * off must not flood someone's notifications.
 */
export async function notifyOnce(userId: string, type: string, text: string, href: string, windowMs = 86_400_000, fromId?: string) {
  // A notice caused by someone the recipient blocked (or who blocked them) is not delivered.
  if (fromId && fromId !== userId && (await isBlockedPair(fromId, userId))) return;
  const recent = await db.notification.findFirst({
    where: { userId, type, text, href, createdAt: { gt: new Date(Date.now() - windowMs) } },
    select: { id: true },
  });
  if (!recent) await db.notification.create({ data: { userId, type, text, href } });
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
}, tx: Prisma.TransactionClient = db) {
  let conv = opts.id ? await tx.conversation.findUnique({ where: { id: opts.id } }) : null;
  if (!conv) conv = await tx.conversation.findFirst({ where: { kind: opts.kind, contextId: opts.contextId } });
  if (!conv)
    conv = await tx.conversation.create({
      data: { kind: opts.kind, contextType: opts.kind, contextId: opts.contextId, title: opts.title.slice(0, 120) },
    });
  const existing = await tx.conversationParticipant.findMany({ where: { conversationId: conv.id }, select: { userId: true } });
  const have = new Set(existing.map((p) => p.userId));
  const want = new Set(opts.userIds);
  const add = [...want].filter((u) => !have.has(u));
  if (add.length)
    await tx.conversationParticipant.createMany({
      data: add.map((userId) => ({ conversationId: conv.id, userId })),
      skipDuplicates: true,
    });
  if (opts.exact) {
    const remove = [...have].filter((u) => !want.has(u));
    if (remove.length) await tx.conversationParticipant.deleteMany({ where: { conversationId: conv.id, userId: { in: remove } } });
  }
  return conv.id;
}

/** Notifies other participants of a new message, at most once per conversation per 5 minutes each. */
export async function notifyNewMessage(conversationId: string, senderId: string, senderName: string, title: string) {
  const href = `/chats/${conversationId}`;
  const others = await db.conversationParticipant.findMany({
    where: {
      conversationId, userId: { not: senderId },
      user: {
        ...visiblePeer(senderId),
        notifications: { none: { type: "chat", href, createdAt: { gt: new Date(Date.now() - MESSAGE_NOTIFY_WINDOW_MS) } } },
      },
    },
    select: { userId: true },
  });
  const conversation = await db.conversation.findUnique({ where: { id: conversationId } });
  if (!conversation || !others.length) return;
  const recipients = others.map(p => p.userId);
  const contextId = conversation.contextId ?? "";
  const eligible = conversation.kind === "COMMUNITY"
    ? await db.communityMember.findMany({ where: { communityId: contextId, status: "ACTIVE", userId: { in: recipients } }, select: { userId: true } })
    : conversation.kind === "EVENT"
    ? await db.eventRsvp.findMany({ where: { eventId: contextId, status: "GOING", userId: { in: recipients } }, select: { userId: true } })
    : others;
  if (eligible.length) await db.notification.createMany({
    data: eligible.map(({ userId }) => ({ userId, type: "chat", text: `${senderName} sent a message in ${title || "a chat"}.`, href })),
  });
}

export async function profileFor(userId: string) {
  return db.userProfile.findUnique({ where: { userId } });
}
export const emptyProfile = { interests: [] as string[], musicGenres: [] as string[], intents: [] as string[], homeCityId: null as string | null };

/** Social surfaces have no invite token. Only personal invitations and current
 * registrations grant access to unlisted and private events. */
export function socialEventWhere(user: User | null): Prisma.EventWhereInput {
  if (user?.role === "ADMIN") return {};
  const publicEvent: Prisma.EventWhereInput = { visibility: "PUBLIC", isAdult: false };
  return { OR: [
    ...(user ? [{ createdById: user.id }, { organizer: { ownerId: user.id } }] : []),
    { status: "PUBLISHED", AND: [
      { OR: [{ createdById: null }, { createdBy: visiblePeer(user?.id) }] },
      { OR: [
        publicEvent,
        ...(user ? [
          { invites: { some: { userId: user.id } } },
          { rsvps: { some: { userId: user.id, status: { not: "CANCELED" as const } } } },
        ] : []),
      ] },
    ] },
  ] };
}

export function socialOutingWhere(user: User | null): Prisma.OutingWhereInput {
  return {
    host: visiblePeer(user?.id),
    AND: [
      { OR: [{ eventId: null }, { event: socialEventWhere(user) }] },
      { OR: [{ venueId: null }, { venue: { status: "ACTIVE", ...(!user && { adultOnly: false }) } }] },
      { OR: [
        { visibility: "PUBLIC", status: { not: "CANCELED" } },
        ...(user ? [
          { hostId: user.id },
          { members: { some: { userId: user.id, status: { in: ["ACCEPTED", "INVITED", "REQUESTED"] as ("ACCEPTED"|"INVITED"|"REQUESTED")[] } } } },
        ] : []),
      ] },
    ],
  };
}

export async function visibleEvent(eventId: string, user: User | null) {
  return db.event.findFirst({
    where: { id: eventId, ...socialEventWhere(user) },
    select: { id: true, title: true, slug: true, startsAt: true, cityId: true, visibility: true, status: true, createdById: true, isAdult: true, category: true, imageUrl: true, venueName: true, timezone: true, city: { select: { slug: true, name: true } } },
  });
}
