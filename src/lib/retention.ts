// Data retention (owner decision 2026-12-25; docs/DATA_RETENTION.md, stated on /privacy). Runs with the recurring
// refresh job (src/lib/jobs/refresh.ts). Each rule deletes in small batches until nothing is due, so a run is
// idempotent and safe to repeat or interrupt. Only the rows listed here are ever touched:
//   - safety reports, once handled (RESOLVED or DISMISSED), 2 years after their last change; open reports stay
//     until a moderator handles them;
//   - staff audit log (admin console and Slack staff actions, "admin.*" and "slack.*"): 3 years;
//   - security and sign-in log ("account.login.*", "account.register.*", OAuth and WorkOS sign-in outcomes,
//     "auth.*") and used or expired one-time sign-in codes: 1 year;
//   - notifications: 6 months;
//   - support requests: 1 year after they were closed; open requests stay.
// Messages are kept until the member or the account deletes them; deleted accounts are purged after their grace
// period by src/lib/account/deletion.ts. Other audit entries (member actions, payments, account deletion records)
// are not covered by this policy and are left alone.
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

const DAY = 86_400_000;
export const RETENTION_DAYS = { reports: 730, staffAudit: 1095, securityLog: 365, notifications: 183, supportTickets: 365 } as const;

/** Audit actions that are staff actions (admin console, dating moderation mirror, Slack staff commands). */
export const STAFF_AUDIT_PREFIXES = ["admin.", "slack."];
/** Audit actions that record sign-in and security events. */
export const SECURITY_AUDIT_PREFIXES = ["account.login.", "account.register.", "account.oauth_", "account.workos_", "auth."];

const anyPrefix = (prefixes: string[]): Prisma.AuditLogWhereInput => ({ OR: prefixes.map((p) => ({ action: { startsWith: p } })) });

export type RetentionResult = { reports: number; suspensions: number; staffAudit: number; securityLog: number; loginCodes: number; notifications: number; supportTickets: number };

type Rule = { key: keyof RetentionResult; ids: (before: Date, take: number) => Promise<string[]>; remove: (ids: string[]) => Promise<{ count: number }>; days: number };

const rules: Rule[] = [
  {
    key: "reports",
    days: RETENTION_DAYS.reports,
    ids: async (before, take) =>
      (await db.report.findMany({ where: { status: { not: "OPEN" }, NOT: { appeal: { is: { decision: null } } }, updatedAt: { lt: before } }, select: { id: true }, take })).map((r) => r.id),
    remove: (ids) => db.report.deleteMany({ where: { id: { in: ids }, status: { not: "OPEN" }, NOT: { appeal: { is: { decision: null } } } } }),
  },
  {
    key: "suspensions",
    days: RETENTION_DAYS.reports,
    ids: async (before, take) => (await db.suspension.findMany({ where: { liftedAt: { lt: before } }, select: { id: true }, take })).map((r) => r.id),
    remove: (ids) => db.suspension.deleteMany({ where: { id: { in: ids } } }),
  },
  {
    key: "staffAudit",
    days: RETENTION_DAYS.staffAudit,
    ids: async (before, take) =>
      (await db.auditLog.findMany({ where: { createdAt: { lt: before }, ...anyPrefix(STAFF_AUDIT_PREFIXES) }, select: { id: true }, take })).map((r) => r.id),
    remove: (ids) => db.auditLog.deleteMany({ where: { id: { in: ids } } }),
  },
  {
    key: "securityLog",
    days: RETENTION_DAYS.securityLog,
    ids: async (before, take) =>
      (await db.auditLog.findMany({ where: { createdAt: { lt: before }, ...anyPrefix(SECURITY_AUDIT_PREFIXES) }, select: { id: true }, take })).map((r) => r.id),
    remove: (ids) => db.auditLog.deleteMany({ where: { id: { in: ids } } }),
  },
  {
    key: "loginCodes",
    days: RETENTION_DAYS.securityLog,
    ids: async (before, take) => (await db.loginCode.findMany({ where: { createdAt: { lt: before } }, select: { id: true }, take })).map((r) => r.id),
    remove: (ids) => db.loginCode.deleteMany({ where: { id: { in: ids } } }),
  },
  {
    key: "notifications",
    days: RETENTION_DAYS.notifications,
    ids: async (before, take) => (await db.notification.findMany({ where: { createdAt: { lt: before } }, select: { id: true }, take })).map((r) => r.id),
    remove: (ids) => db.notification.deleteMany({ where: { id: { in: ids } } }),
  },
  {
    key: "supportTickets",
    days: RETENTION_DAYS.supportTickets,
    ids: async (before, take) =>
      (await db.supportTicket.findMany({ where: { status: "CLOSED", updatedAt: { lt: before } }, select: { id: true }, take })).map((r) => r.id),
    remove: (ids) => db.supportTicket.deleteMany({ where: { id: { in: ids }, status: "CLOSED" } }),
  },
];

/** Deletes everything past its retention period, `batch` rows at a time, at most `maxBatches` batches per rule. */
export async function applyRetention(opts: { now?: Date; batch?: number; maxBatches?: number } = {}): Promise<RetentionResult> {
  const now = (opts.now ?? new Date()).getTime();
  const batch = opts.batch ?? 500;
  const maxBatches = opts.maxBatches ?? 200;
  const out: RetentionResult = { reports: 0, suspensions: 0, staffAudit: 0, securityLog: 0, loginCodes: 0, notifications: 0, supportTickets: 0 };
  for (const rule of rules) {
    const before = new Date(now - rule.days * DAY);
    for (let i = 0; i < maxBatches; i++) {
      const ids = await rule.ids(before, batch);
      if (!ids.length) break;
      out[rule.key] += (await rule.remove(ids)).count;
      if (ids.length < batch) break;
    }
  }
  return out;
}
