// GET unread-counts: badge numbers for the social shell (messages + notifications).
import { db } from "@/lib/db";
import { ok, signedIn, type Ctx } from "../http";

export async function unreadCounts(userId: string) {
  const parts = await db.conversationParticipant.findMany({
    where: { userId },
    select: { conversationId: true, lastReadAt: true },
    take: 500,
  });
  const [messages, notifications] = await Promise.all([
    parts.length
      ? db.message.count({
          where: {
            senderId: { not: userId },
            OR: parts.map((p) => ({ conversationId: p.conversationId, createdAt: { gt: p.lastReadAt } })),
          },
        })
      : 0,
    db.notification.count({ where: { userId, readAt: null } }),
  ]);
  return { messages, notifications };
}

export async function unreadHandler(ctx: Ctx): Promise<Response | null> {
  if (ctx.route !== "unread-counts" || ctx.method !== "GET") return null;
  const u = signedIn(ctx);
  return ok(await unreadCounts(u.id));
}
