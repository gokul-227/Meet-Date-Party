import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { assert } from "@/lib/security";
import { requirePermission } from "@/lib/admin/permissions";
import { decidesAlone, liftSuspensions, waitedLongEnough } from "@/lib/suspensions";
import { body, ok, signedIn, type Handler } from "../http";

const submission = z.object({
  reportId: z.string().min(1).max(100),
  reason: z.enum(["Missed context", "Incorrect outcome", "Safety concern"]),
}).strict();
const review = z.union([
  z.object({ reportId: z.string().min(1).max(100), decision: z.enum(["UPHELD", "REOPENED"]) }).strict(),
  z.object({
    suspensionId: z.string().min(1).max(100),
    decision: z.enum(["UPHELD", "LIFTED"]),
    note: z.string().trim().max(500).default(""),
  }).strict(),
]);

/** What a reporter is told about their report: waiting, action taken, or no action needed. */
export function reportOutcome(status: string, resolution: string | null): "WAITING" | "ACTION" | "NONE" {
  if (status === "OPEN") return "WAITING";
  if (status === "DISMISSED") return "NONE";
  return /^(REMOVE_CONTENT|SUSPEND_USER)\b/.test(resolution ?? "") ? "ACTION" : "NONE";
}

export const appealsHandler: Handler = async (ctx) => {
  const me = signedIn(ctx);
  if (ctx.route === "appeals") {
    if (ctx.method === "GET") {
      // Every report this member made, waiting ones too. The outcome is told in two words; the moderator's
      // note and who decided stay with staff.
      const rows = await db.report.findMany({
        where: { reporterId: me.id },
        select: {
          id: true, targetType: true, createdAt: true, status: true, reviewerId: true, reason: true, resolution: true,
          appeal: { select: { decision: true } },
        },
        orderBy: { updatedAt: "desc" }, take: 50,
      });
      return ok(rows.map(({ reviewerId, resolution, ...row }) => ({
        ...row,
        outcome: reportOutcome(row.status, resolution),
        eligible: !!reviewerId && row.status !== "OPEN",
      })));
    }
    const { reportId, reason } = await body(ctx.req, submission);
    await db.$transaction(async tx => {
      const r = await tx.report.findFirst({ where: { id: reportId, reporterId: me.id }, include: { appeal: true } });
      assert(r, 404, "Report not found.");
      if (r.appeal) return;
      assert(r.status !== "OPEN" && r.reviewerId, 409, "This report cannot be appealed online.");
      const inserted = await tx.reportAppeal.createMany({
        data: [{ reportId, originalReviewerId: r.reviewerId, reason }], skipDuplicates: true,
      });
      if (inserted.count) await tx.auditLog.create({ data: { action: "appeal.submitted", targetId: reportId, actorId: me.id } });
    });
    return ok({ ok: true });
  }
  if (ctx.route !== "appeals/review") return null;
  requirePermission(me, "reports.manage");
  // One staff member decides appeals alone. Once there is a second, they get first go at each one.
  const alone = await decidesAlone(me);
  const late = { lt: waitedLongEnough() };
  const eligible: Prisma.ReportAppealWhereInput = {
    decision: null, report: { reporterId: { not: me.id } },
    ...(alone ? {} : { OR: [{ createdAt: late }, { originalReviewerId: { not: me.id }, report: { NOT: { reviewerId: me.id } } }] }),
  };
  const open: Prisma.SuspensionWhereInput = {
    decision: null, liftedAt: null, userId: { not: me.id }, user: { suspended: true, deletedAt: null },
    ...(alone ? {} : { OR: [{ appealedAt: late }, { actorId: null }, { actorId: { not: me.id } }] }),
  };
  if (ctx.method === "GET") {
    const [reports, suspensions] = await Promise.all([
      db.reportAppeal.findMany({
        where: eligible, take: 50, orderBy: { createdAt: "asc" },
        select: { reportId: true, reason: true, originalReviewerId: true, report: { select: {
          reason: true, resolution: true, targetType: true, status: true,
        } } },
      }),
      db.suspension.findMany({
        where: { ...open, appealedAt: { not: null } }, take: 50, orderBy: { appealedAt: "asc" },
        select: { id: true, reason: true, appeal: true, appealedAt: true, createdAt: true, actorId: true, user: { select: { username: true } } },
      }),
    ]);
    return ok({
      reports: reports.map(({ originalReviewerId, ...r }) => ({ ...r, mine: originalReviewerId === me.id })),
      suspensions: suspensions.map(({ actorId, ...r }) => ({ ...r, mine: actorId === me.id })),
    });
  }
  const input = await body(ctx.req, review);
  if ("suspensionId" in input) {
    requirePermission(me, "users.suspend");
    const { suspensionId, decision, note } = input;
    await db.$transaction(async tx => {
      const claimed = await tx.suspension.updateMany({
        where: { ...open, id: suspensionId, appealedAt: { not: null } },
        data: { reviewerId: me.id, decision, decisionNote: note, decidedAt: new Date(), ...(decision === "LIFTED" ? { liftedAt: new Date() } : {}) },
      });
      assert(claimed.count, 403, "This appeal is unavailable for review.");
      const { userId } = await tx.suspension.findUniqueOrThrow({ where: { id: suspensionId }, select: { userId: true } });
      if (decision === "LIFTED") {
        // While a deletion the member asked for is pending the account stays hidden; only the staff decision goes.
        const u = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { role: true, deletionRequestedAt: true } });
        assert(u.role !== "ADMIN" || me.staffRole === "OWNER", 403, "Only an owner can change a staff suspension.");
        await tx.user.update({ where: { id: userId, deletedAt: null }, data: u.deletionRequestedAt ? { suspendedBeforeDeletion: false } : { suspended: false } });
        await liftSuspensions(tx, userId);
        await tx.auditLog.create({ data: { actorId: me.id, action: "admin.user.unsuspend", targetId: userId, detail: "appeal accepted" } });
      }
      await tx.auditLog.create({ data: { actorId: me.id, action: "suspension.appeal." + decision, targetId: userId } });
    });
    return ok({ ok: true });
  }
  const { reportId, decision } = input;
  await db.$transaction(async tx => {
    // Claim and decide in one conditional write, even if two reviewers opened the queue.
    const claimed = await tx.reportAppeal.updateMany({
      where: { ...eligible, reportId },
      data: { reviewerId: me.id, decision, decidedAt: new Date() },
    });
    assert(claimed.count, 403, "This appeal is unavailable for review.");
    if (decision === "REOPENED") {
      await tx.report.update({ where: { id: reportId }, data: { status: "OPEN" } });
    }
    await tx.auditLog.create({ data: { actorId: me.id, action: "appeal." + decision, targetId: reportId } });
    const { reporterId } = await tx.report.findUniqueOrThrow({ where: { id: reportId }, select: { reporterId: true } });
    if (reporterId)
      await tx.notification.create({
        data: {
          userId: reporterId,
          type: "report",
          text: decision === "REOPENED" ? "Your appeal was accepted: your report is being looked at again." : "Your appeal was answered: the decision stands.",
          href: "/settings#appeals",
        },
      });
  });
  return ok({ ok: true });
};
