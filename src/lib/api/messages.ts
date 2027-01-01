// Conversations, read notifications and reports.
import { directAccess } from "@/lib/discovery/chat-access";
import * as slack from "@/lib/slack";
import { limitFor } from "@/lib/discovery/admin-moderation";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  assert,
  requireUser,
  verifiedUser,
  rateLimit,
  audit,
  canViewProfile,
  isBlockedEitherWay,
} from "@/lib/security";
import { json, id, type ApiCall } from "./shared";

export async function messageRoutes({ req, path, route }: ApiCall, user: Awaited<ReturnType<typeof requireUser>>): Promise<Response | undefined> {
  if (route === "conversations") {
    await verifiedUser();
    const { recipientId } = z
      .object({ recipientId: id })
      .parse(await json(req));
    assert(recipientId !== user.id, 400, "Choose another person.");
    const recipient = await db.user.findFirst({
      where: { id: recipientId, suspended: false },
      include: { settings: true },
    });
    assert(
      recipient &&
        recipient.settings?.allowMessages !== false &&
        (await canViewProfile(recipient.id, user)),
      403,
      "This account is not accepting messages.",
    );
    const pairKey = [user.id, recipientId].sort().join(":");
    // First contact with someone new is limited per day, so a fresh account cannot message everyone.
    if (!(await db.conversation.findUnique({ where: { pairKey }, select: { id: true } })))
      for (const [key, max, win] of [["dm-new-hour:" + user.id, 10, 3600], ["dm-new-day:" + user.id, 30, 86400]] as const)
        await rateLimit(key, max, win, "You have started many new conversations recently. Reply to your existing chats or try again later.");
    const c = await db.conversation.upsert({
      where: { pairKey },
      create: {
        pairKey,
        participants: {
          create: [{ userId: user.id }, { userId: recipientId }],
        },
      },
      update: {},
    });
    return NextResponse.json({ id: c.id });
  }
  if (path[0] === "conversations" && path[1]) {
    const c = await db.conversation.findFirst({
      where: { id: path[1], ...directAccess(user.id) },
      include: {
        participants: {
          include: { user: { include: { settings: true } } },
        },
      },
    });
    assert(c, 403, "Conversation access denied.");
    if (path[2] === "read") {
      await db.conversationParticipant.update({
        where: {
          conversationId_userId: { conversationId: c.id, userId: user.id },
        },
        data: { lastReadAt: new Date() },
      });
      return NextResponse.json({ ok: true });
    }
    if (path[2] === "messages") {
      await limitFor("message", user.id);
      await verifiedUser();
      const data = z
        .object({ body: z.string().max(4000), mediaId: id.optional() })
        .parse(await json(req));
      assert(
        data.body.trim() || data.mediaId,
        400,
        "Write a message or attach media.",
      );
      const recipient = c.participants.find((p) => p.userId !== user.id);
      assert(
        recipient &&
          !recipient.user.suspended &&
          recipient.user.settings?.allowMessages !== false &&
          !(await isBlockedEitherWay(user.id, recipient.userId)),
        403,
        "This account is not accepting messages.",
      );
      if (data.mediaId)
        assert(
          await db.media.findFirst({
            where: {
              id: data.mediaId,
              ownerId: user.id,
              purpose: "message",
              messages: { none: {} },
            },
          }),
          400,
          "Invalid attachment.",
        );
      const m = await db.$transaction(async (tx) => {
        const message = await tx.message.create({
          data: { conversationId: c.id, senderId: user.id, ...data },
        });
        await tx.conversation.update({
          where: { id: c.id },
          data: { updatedAt: new Date() },
        });
        await tx.notification.create({
          data: {
            userId: recipient.userId,
            type: "message",
            text: `New message from ${user.name}.`,
            href: "/messages?conversation=" + c.id,
          },
        });
        return message;
      });
      return NextResponse.json({ id: m.id }, { status: 201 });
    }
  }
  if (route === "notifications/read") {
    const { id: notificationId, ids } = z
      .object({ id: id.optional(), ids: z.array(id).min(1).max(100).optional() })
      .parse(await json(req));
    await db.notification.updateMany({
      where: {
        userId: user.id,
        ...(ids ? { id: { in: ids } } : notificationId ? { id: notificationId } : {}),
      },
      data: { readAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  }
  if (route === "reports") {
    await limitFor("report", user.id);
    const data = z
      .object({
        postId: id.optional(),
        reason: z.string().trim().min(10).max(2000),
      })
      .parse(await json(req));
    if (data.postId)
      assert(
        await db.post.findUnique({ where: { id: data.postId } }),
        404,
        "Post not found.",
      );
    const report = await db.report.create({
      data: { reporterId: user.id, ...data },
    });
    await audit(user.id, "report.create", report.id);
    slack.notifyReport(report.id, data.postId ? "POST" : "GENERAL");
    return NextResponse.json({ id: report.id }, { status: 201 });
  }
}
