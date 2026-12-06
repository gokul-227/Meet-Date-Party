// Users, staff and entitlements (admin console › Users / Staff; Slack /mdp users …).
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { notifySecurity } from "@/lib/slack";
import { purgeUser } from "@/lib/account/deletion";
import { type Actor, ci, notSelf, paged, paging, writeAudit } from "./core";

export const userFilter = z.object({
  q: z.string().max(100).optional(),
  role: z.enum(["SUBSCRIBER", "CREATOR", "ADMIN"]).optional(),
  status: z.enum(["active", "suspended", "unverified"]).optional(),
  page: z.coerce.number().optional(),
  take: z.coerce.number().optional(),
});

const card = { id: true, username: true, name: true, email: true, role: true, suspended: true, emailVerifiedAt: true, createdAt: true } as const;

export async function listUsers(f: z.infer<typeof userFilter>) {
  const p = paging(f);
  const where: Prisma.UserWhereInput = {
    role: f.role,
    suspended: f.status === "suspended" ? true : f.status === "active" ? false : undefined,
    emailVerifiedAt: f.status === "unverified" ? null : undefined,
    OR: f.q ? [{ id: f.q }, { email: ci(f.q) }, { username: ci(f.q) }, { name: ci(f.q) }] : undefined,
  };
  const [rows, total] = await Promise.all([
    db.user.findMany({ where, orderBy: { createdAt: "desc" }, take: p.take, skip: p.skip, select: { ...card, _count: { select: { sessions: true, posts: true } } } }),
    db.user.count({ where }),
  ]);
  return paged(rows, total, p);
}

export async function userDetail(id: string) {
  const u = await db.user.findUnique({
    where: { id },
    select: {
      ...card, updatedAt: true, ageConfirmedAt: true,
      creator: { select: { verification: true, verificationNote: true, category: true } },
      oauthAccounts: { select: { provider: true, createdAt: true } },
      _count: { select: { sessions: true, posts: true, comments: true, reports: true, followers: true, communitiesOwned: true, eventsCreated: true } },
    },
  });
  if (!u) throw new HttpError(404, "User not found.");
  const [lastSession, subscriptions, audience, purchases, tips, reportsAgainst, audits, slack] = await Promise.all([
    db.session.findFirst({ where: { userId: id }, orderBy: { createdAt: "desc" }, select: { createdAt: true, expiresAt: true } }),
    db.subscription.findMany({ where: { subscriberId: id }, take: 20, orderBy: { createdAt: "desc" }, select: { id: true, status: true, priceCents: true, currency: true, currentPeriodEnd: true, renew: true, creator: { select: { username: true } } } }),
    db.subscription.count({ where: { creatorId: id, status: "ACTIVE" } }),
    db.postPurchase.findMany({ where: { userId: id }, take: 20, orderBy: { createdAt: "desc" }, select: { id: true, amountCents: true, currency: true, status: true, createdAt: true } }),
    db.tip.count({ where: { senderId: id } }),
    db.report.count({ where: { targetType: "USER", targetId: id } }),
    db.auditLog.findMany({ where: { targetId: id }, orderBy: { createdAt: "desc" }, take: 20, include: { actor: { select: { username: true } } } }),
    db.slackIdentity.count({ where: { userId: id } }),
  ]);
  return { user: u, lastSession, entitlements: { subscriptions, purchases, tips, activeSubscribers: audience }, reportsAgainst, audits, slackLinks: slack };
}

async function target(id: string) {
  const u = await db.user.findUnique({ where: { id }, select: { id: true, username: true, role: true, suspended: true, deletionRequestedAt: true, deletedAt: true } });
  if (!u) throw new HttpError(404, "User not found.");
  return u;
}

export async function setSuspended(actor: Actor, id: string, suspended: boolean, reason = "", via = "console") {
  notSelf(actor, id);
  const u = await target(id);
  await db.$transaction([
    // Pending self-deletion: the account stays hidden; the admin decision is remembered for a later restore.
    db.user.update({
      where: { id },
      data: u.deletionRequestedAt && !u.deletedAt ? { suspended: true, suspendedBeforeDeletion: suspended } : { suspended },
    }),
    ...(suspended ? [db.session.deleteMany({ where: { userId: id } })] : []),
  ]);
  await writeAudit(actor, suspended ? "admin.user.suspend" : "admin.user.unsuspend", id, `@${u.username} ${reason}`.trim(), via);
  if (suspended) notifySecurity("Account suspended (sessions revoked)", { user: `@${u.username}`, by: `@${actor.username}`, via });
  return { ok: true };
}

export async function signOutEverywhere(actor: Actor, id: string, reason = "", via = "console") {
  const u = await target(id);
  const { count } = await db.session.deleteMany({ where: { userId: id } });
  await writeAudit(actor, "admin.user.signout", id, `@${u.username}: ${count} sessions ${reason}`.trim(), via);
  return { ok: true, sessions: count };
}

export async function setRole(actor: Actor, id: string, role: "SUBSCRIBER" | "CREATOR" | "ADMIN", reason = "", via = "console") {
  notSelf(actor, id);
  const u = await target(id);
  if (u.role === role) return { ok: true, unchanged: true };
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { role } });
    if (role === "SUBSCRIBER")
      await tx.subscription.updateMany({ where: { creatorId: id, status: { in: ["ACTIVE", "CANCELED"] } }, data: { renew: false, status: "CANCELED" } });
    if (u.role === "ADMIN") await tx.slackIdentity.deleteMany({ where: { userId: id } });
  });
  await writeAudit(actor, "admin.user.role", id, `@${u.username}: ${u.role} → ${role} ${reason}`.trim(), via);
  notifySecurity("Role changed", { user: `@${u.username}`, from: u.role, to: role, by: `@${actor.username}`, via });
  return { ok: true };
}

export async function deleteUser(actor: Actor, id: string, reason = "", via = "console") {
  notSelf(actor, id);
  const u = await target(id);
  if (u.role === "ADMIN") throw new HttpError(409, "Demote an admin before deleting it.");
  // SEC-010: same anonymise-and-purge routine as self-service deletion (financial/report rows are kept,
  // anonymised; media objects are deleted from storage), so it no longer fails for real users.
  const r = await purgeUser(id, { actorId: actor.id, reason: `admin @${actor.username} ${reason}`.trim() });
  await writeAudit(actor, "admin.user.delete", id, `@${u.username} ${reason}${r.mediaFailed.length ? ` (${r.mediaFailed.length} media objects left)` : ""}`.trim(), via);
  notifySecurity("Account deleted", { user: `@${u.username}`, by: `@${actor.username}`, via });
  return { ok: true };
}

/** Entitlements: cancel a creator subscription held by this user (no refund; refunds are in Billing). */
export async function revokeSubscription(actor: Actor, subscriptionId: string, reason = "", via = "console") {
  const s = await db.subscription.findUnique({ where: { id: subscriptionId }, select: { id: true, subscriberId: true, status: true } });
  if (!s) throw new HttpError(404, "Subscription not found.");
  await db.subscription.update({ where: { id: s.id }, data: { status: "CANCELED", renew: false } });
  await writeAudit(actor, "admin.entitlement.revoke", s.subscriberId, `subscription ${s.id} (${s.status} → CANCELED) ${reason}`.trim(), via);
  return { ok: true };
}

export async function staff() {
  const rows = await db.user.findMany({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" }, select: { ...card } });
  const ids = rows.map((r) => r.id);
  const [slack, last] = await Promise.all([
    db.slackIdentity.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _count: true }),
    db.auditLog.groupBy({ by: ["actorId"], where: { actorId: { in: ids } }, _max: { createdAt: true }, _count: true }),
  ]);
  return {
    rows: rows.map((r) => ({
      ...r,
      slackLinks: slack.find((s) => s.userId === r.id)?._count ?? 0,
      lastAction: last.find((l) => l.actorId === r.id)?._max.createdAt ?? null,
      actions: last.find((l) => l.actorId === r.id)?._count ?? 0,
    })),
  };
}
