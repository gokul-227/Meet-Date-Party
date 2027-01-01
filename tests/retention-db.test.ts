// DB integration: the data-retention clean-up deletes exactly what the policy names, once it is past its period,
// and nothing else (docs/DATA_RETENTION.md).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { applyRetention, RETENTION_DAYS } from "@/lib/retention";

const TAG = "ret" + Math.random().toString(36).slice(2, 8);
const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY);
let u: User;

beforeAll(async () => {
  u = await db.user.create({ data: { email: `${TAG}@example.test`, username: TAG, name: "Retention Example", ageConfirmedAt: new Date() } });
});
afterAll(async () => {
  await db.report.deleteMany({ where: { reporterId: u.id } });
  await db.supportTicket.deleteMany({ where: { subject: TAG } });
  await db.auditLog.deleteMany({ where: { targetId: { startsWith: TAG } } });
  await db.loginCode.deleteMany({ where: { emailHash: { startsWith: TAG } } });
  await db.user.deleteMany({ where: { id: u.id } });
  await db.$disconnect();
});

// Prisma sets updatedAt itself, so age rows with raw SQL after creating them.
async function age(table: string, id: string, at: Date) {
  await db.$executeRawUnsafe(`UPDATE "${table}" SET "createdAt"=$1${table === "LoginCode" ? "" : `, "updatedAt"=$1`} WHERE id=$2`, at, id);
}

describe("data retention", () => {
  it("deletes each kind of record after its own period and keeps everything else", async () => {
    const report = (status: "OPEN" | "RESOLVED" | "DISMISSED", days: number) =>
      db.report.create({ data: { reporterId: u.id, targetType: "USER", targetId: u.id, reason: TAG, status } }).then(async (r) => (await age("Report", r.id, ago(days)), r.id));
    const log = (action: string, days: number) =>
      db.auditLog.create({ data: { action, targetId: `${TAG}-${action}-${days}` } }).then(async (r) => (await age("AuditLog", r.id, ago(days)), r.id));
    const note = (days: number) =>
      db.notification.create({ data: { userId: u.id, type: "like", text: TAG, href: "/" } }).then(async (r) => (await age("Notification", r.id, ago(days)), r.id));
    const code = (days: number) =>
      db.loginCode.create({ data: { emailHash: `${TAG}-${days}`, codeHash: "x", expiresAt: ago(days) } }).then(async (r) => (await age("LoginCode", r.id, ago(days)), r.id));

    const ticket = (status: "OPEN" | "CLOSED", days: number) =>
      db.supportTicket.create({ data: { email: `${TAG}@example.test`, subject: TAG, message: TAG, status } }).then(async (r) => (await age("SupportTicket", r.id, ago(days)), r.id));

    const gone = [
      await ticket("CLOSED", RETENTION_DAYS.supportTickets + 1),
      await report("RESOLVED", RETENTION_DAYS.reports + 1),
      await report("DISMISSED", RETENTION_DAYS.reports + 30),
      await log("admin.user.suspend", RETENTION_DAYS.staffAudit + 1),
      await log("admin.dating.member.suspended", RETENTION_DAYS.staffAudit + 1),
      await log("slack.command", RETENTION_DAYS.staffAudit + 1),
      await log("account.login.code", RETENTION_DAYS.securityLog + 1),
      await log("account.oauth_failed", RETENTION_DAYS.securityLog + 1),
      await note(RETENTION_DAYS.notifications + 1),
      await code(RETENTION_DAYS.securityLog + 1),
    ];
    const kept = [
      await ticket("OPEN", RETENTION_DAYS.supportTickets + 400),
      await ticket("CLOSED", RETENTION_DAYS.supportTickets - 1),
      await report("OPEN", RETENTION_DAYS.reports + 400),
      await report("RESOLVED", RETENTION_DAYS.reports - 1),
      await log("admin.user.suspend", RETENTION_DAYS.staffAudit - 1),
      await log("account.login.code", RETENTION_DAYS.securityLog - 1),
      await log("account.purge", 4000),
      await log("post.save", 4000),
      await log("creator.payment", 4000),
      await note(RETENTION_DAYS.notifications - 1),
      await code(RETENTION_DAYS.securityLog - 1),
    ];

    await applyRetention({ batch: 2 });
    const exists = async (id: string) =>
      Boolean(
        (await db.report.findUnique({ where: { id } })) ??
          (await db.auditLog.findUnique({ where: { id } })) ??
          (await db.notification.findUnique({ where: { id } })) ??
          (await db.loginCode.findUnique({ where: { id } })) ??
          (await db.supportTicket.findUnique({ where: { id } })),
      );
    for (const id of gone) expect(await exists(id), id).toBe(false);
    for (const id of kept) expect(await exists(id), id).toBe(true);

    // Idempotent: a second run finds nothing more of ours to delete.
    await applyRetention();
    for (const id of kept) expect(await exists(id), id).toBe(true);
  });
});
