import { db } from "@/lib/db";
import { allowedGroups, directAccess, unreadByConversation } from "../chat-access";
import { ok, signedIn, type Ctx } from "../http";

export async function unreadCounts(userId: string) {
  const parts = await db.conversationParticipant.findMany({
    where: { userId, conversation: { OR: [directAccess(userId), { kind: { not: "DIRECT" } }] } },
    select: { conversationId: true, lastReadAt: true, conversation: { select: { id: true, kind: true, contextId: true } } },
    orderBy: { conversation: { updatedAt: "desc" } },
    take: 500,
  });
  const allowed = await allowedGroups(userId, parts.map(p => p.conversation));
  const [counts, notifications] = await Promise.all([
    unreadByConversation(userId, parts.filter(p => p.conversation.kind === "DIRECT" || allowed.has(p.conversationId))),
    db.notification.count({ where: { userId, readAt: null } }),
  ]);
  return { messages: [...counts.values()].reduce((a,b) => a+b, 0), notifications };
}

export async function unreadHandler(ctx: Ctx): Promise<Response | null> {
  if (ctx.route !== "unread-counts" || ctx.method !== "GET") return null;
  const u = signedIn(ctx);
  return ok(await unreadCounts(u.id));
}
