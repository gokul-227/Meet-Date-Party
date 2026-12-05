// Compliance: audit log (every admin mutation) and security events.
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ci, paged, paging } from "./core";

export const SECURITY_ACTIONS = ["admin.user.role", "admin.user.signout", "admin.user.suspend", "admin.user.unsuspend", "admin.user.delete", "admin.flag.set", "admin.flag.create", "admin.flag.delete", "admin.config.set", "admin.config.update", "admin.billing.refund"];

export async function auditLog(f: { q?: string; action?: string; actor?: string; page?: number; take?: number }, security = false) {
  const p = paging(f);
  const where: Prisma.AuditLogWhereInput = {
    AND: [
      f.action ? { action: { startsWith: f.action } } : {},
      f.actor ? { actor: { username: ci(f.actor) } } : {},
      f.q ? { OR: [{ action: ci(f.q) }, { targetId: f.q }, { detail: ci(f.q) }] } : {},
      security ? { OR: [{ action: { in: SECURITY_ACTIONS } }, { action: { startsWith: "slack.identity" } }, { action: "slack.refused" }, { action: { startsWith: "auth." } }] } : {},
    ],
  };
  const [rows, total] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: p.take, skip: p.skip, include: { actor: { select: { username: true, name: true } } } }),
    db.auditLog.count({ where }),
  ]);
  return paged(rows, total, p);
}
