import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export function visiblePeer(viewerId?: string): Prisma.UserWhereInput {
  return {
    suspended: false,
    ...(viewerId && {
      blocksMade: { none: { blockedId: viewerId } },
      blocksReceived: { none: { blockerId: viewerId } },
    }),
  };
}

export function directAccess(userId: string): Prisma.ConversationWhereInput {
  return {
    kind: "DIRECT",
    participants: { some: { userId }, every: { user: visiblePeer(userId) } },
  };
}

type Context = { id: string; kind: string; contextId: string | null };

// Participant rows can outlive a cancellation, ban or block. Check the source
// membership in batches for both inbox previews and individual chat requests.
export async function allowedGroups(userId: string, conversations: Context[]) {
  const ids = (kind: string) => conversations.flatMap(c => c.kind === kind && c.contextId ? [c.contextId] : []);
  const events = ids("EVENT"), outings = ids("OUTING"), communities = ids("COMMUNITY");
  const [ev, out, com] = await Promise.all([
    events.length ? db.event.findMany({
      where: {
        id: { in: events }, status: "PUBLISHED",
        OR: [{ createdById: null }, { createdBy: visiblePeer(userId) }],
        rsvps: { some: { userId, status: "GOING" } },
      }, select: { id: true },
    }) : [],
    outings.length ? db.outing.findMany({
      where: {
        id: { in: outings }, status: { not: "CANCELED" }, host: visiblePeer(userId),
        OR: [{ hostId: userId }, { members: { some: { userId, status: "ACCEPTED" } } }],
      }, select: { id: true, conversationId: true },
    }) : [],
    communities.length ? db.community.findMany({
      where: { id: { in: communities }, removed: false, members: { some: { userId, status: "ACTIVE" } } },
      select: { id: true, conversationId: true },
    }) : [],
  ]);
  return new Set(conversations.filter(c =>
    c.kind === "GROUP" ||
    (c.kind === "EVENT" && ev.some(e => e.id === c.contextId)) ||
    (c.kind === "OUTING" && out.some(o => o.id === c.contextId && o.conversationId === c.id)) ||
    (c.kind === "COMMUNITY" && com.some(g => g.id === c.contextId && g.conversationId === c.id))
  ).map(c => c.id));
}

export async function unreadByConversation(userId: string, parts: {conversationId: string; lastReadAt: Date}[]) {
  if (!parts.length) return new Map<string, number>();
  const counts = await db.message.groupBy({
    by: ["conversationId"],
    where: {
      senderId: { not: userId }, sender: visiblePeer(userId), deletedAt: null,
      OR: parts.map(p => ({ conversationId: p.conversationId, createdAt: { gt: p.lastReadAt } })),
    },
    _count: { _all: true },
  });
  return new Map(counts.map(c => [c.conversationId, c._count._all]));
}
