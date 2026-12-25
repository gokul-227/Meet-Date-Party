// Data retention for the dating service (owner decision 2026-12-25; docs/DATA_RETENTION.md, stated on /privacy).
// Runs once a day from main.ts. Each rule deletes in small batches until nothing is due, so the sweep is idempotent
// and safe to repeat or interrupt. Only these rows are ever touched:
//   - reports, once handled (any status other than 'open'), and moderation actions: 2 years;
//   - staff audit events (moderation, photo review, report review and verification decisions): 3 years;
//   - notifications: 6 months.
// Messages are kept until the member or the account deletes them; deleted accounts are purged after their grace
// period by purge.ts. Member audit events (enrolment, blocks, account deletion) are not covered and are kept.
import { query } from "./db.ts";

export const RETENTION_DAYS = { reports: 730, moderation: 730, staffAudit: 1095, notifications: 183 } as const;
/** Staff decisions recorded in audit_events (members' own "verification.request" is not one of them). */
const STAFF_AUDIT = "(action LIKE 'moderation.%' OR action LIKE 'photo.%' OR action LIKE 'report.%' OR (action LIKE 'verification.%' AND action<>'verification.request'))";

const rules = {
  reports: { table: "reports", key: "id", days: RETENTION_DAYS.reports, where: "status<>'open'" },
  moderation: { table: "moderation_actions", key: "id", days: RETENTION_DAYS.moderation, where: "true" },
  staffAudit: { table: "audit_events", key: "id", days: RETENTION_DAYS.staffAudit, where: STAFF_AUDIT },
  notifications: { table: "notifications", key: "id", days: RETENTION_DAYS.notifications, where: "true" },
} as const;
export type RetentionResult = Record<keyof typeof rules, number>;

export async function applyRetention(opts: { now?: Date; batch?: number; maxBatches?: number } = {}): Promise<RetentionResult> {
  const now = opts.now ?? new Date();
  const batch = opts.batch ?? 500;
  const maxBatches = opts.maxBatches ?? 200;
  const out = { reports: 0, moderation: 0, staffAudit: 0, notifications: 0 } as RetentionResult;
  for (const [name, r] of Object.entries(rules) as [keyof typeof rules, (typeof rules)[keyof typeof rules]][]) {
    for (let i = 0; i < maxBatches; i++) {
      const res = await query(
        `DELETE FROM ${r.table} WHERE ${r.key} IN (SELECT ${r.key} FROM ${r.table} WHERE created_at < $1::timestamptz - make_interval(days=>$2) AND ${r.where} LIMIT $3)`,
        [now, r.days, batch],
      );
      out[name] += res.rowCount ?? 0;
      if ((res.rowCount ?? 0) < batch) break;
    }
  }
  return out;
}
