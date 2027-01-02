// Users, staff and entitlements (admin console › Users / Staff; Slack /mdp users …).
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { notifySecurity } from "@/lib/slack";
import { purgeUser } from "@/lib/account/deletion";
import { datingAgeLock, liftDatingAgeLock } from "@/lib/account/dating";
import { type Actor, audited, ci, notSelf, paged, paging, writeAudit } from "./core";
import type { StaffRole } from "./permissions";
import { liftSuspensions, recordSuspension } from "@/lib/suspensions";

export const userFilter = z.object({
  q: z.string().max(100).optional(),
  role: z.enum(["SUBSCRIBER", "CREATOR", "ADMIN"]).optional(),
  status: z.enum(["active", "suspended", "unverified"]).optional(),
  sort: z.enum(["newest", "oldest", "username", "name"]).optional(),
  page: z.coerce.number().optional(),
  take: z.coerce.number().optional(),
});

const card = { id: true, username: true, name: true, email: true, role: true, staffRole: true, suspended: true, emailVerifiedAt: true, createdAt: true } as const;

function userWhere(f: z.infer<typeof userFilter>): Prisma.UserWhereInput {
  return {
    role: f.role,
    suspended: f.status === "suspended" ? true : f.status === "active" ? false : undefined,
    emailVerifiedAt: f.status === "unverified" ? null : undefined,
    OR: f.q ? [{ id: f.q }, { email: ci(f.q) }, { username: ci(f.q) }, { name: ci(f.q) }] : undefined,
  };
}
const ORDER: Record<string, Prisma.UserOrderByWithRelationInput> = { newest: { createdAt: "desc" }, oldest: { createdAt: "asc" }, username: { username: "asc" }, name: { name: "asc" } };

export async function listUsers(f: z.infer<typeof userFilter>) {
  const p = paging(f);
  const where = userWhere(f);
  const [rows, total] = await Promise.all([
    db.user.findMany({ where, orderBy: [ORDER[f.sort ?? "newest"], { id: "asc" }], take: p.take, skip: p.skip, select: { ...card, _count: { select: { sessions: true, posts: true } } } }),
    db.user.count({ where }),
  ]);
  return paged(rows.map(masked), total, p);
}

/** Spec 9.3: emails leave the API masked; POST users/<id>/reveal returns the full value and is audited. */
export function maskEmail(email: string) {
  const [local, domain = ""] = email.split("@");
  const [host, ...rest] = domain.split(".");
  const m = (v: string) => (v.length <= 1 ? v + "•" : v[0] + "•".repeat(Math.min(6, v.length - 1)));
  return `${m(local)}@${m(host ?? "")}${rest.length ? "." + rest.join(".") : ""}`;
}
const masked = <T extends { email: string }>(r: T) => ({ ...r, email: maskEmail(r.email) });

export async function revealEmail(actor: Actor, id: string, via = "console") {
  const u = await db.user.findUnique({ where: { id }, select: { email: true, username: true } });
  if (!u) throw new HttpError(404, "User not found.");
  await writeAudit(actor, "admin.pii.reveal", id, `email of @${u.username}`, via);
  return { email: u.email };
}

/** CSV of the current filter (max 5000 rows, masked emails, no secrets). Audited. */
export async function exportUsers(actor: Actor, f: z.infer<typeof userFilter>, via = "console") {
  const where = userWhere(f);
  const rows = await db.user.findMany({ where, orderBy: { createdAt: "desc" }, take: 5000, select: card });
  const esc = (v: unknown) => { const t = v instanceof Date ? v.toISOString() : String(v ?? ""); return /[",\n]/.test(t) || /^[=+\-@]/.test(t) ? `"${t.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : t; };
  const head = ["id", "username", "name", "email_masked", "role", "suspended", "email_verified_at", "created_at"];
  const csv = [head.join(","), ...rows.map((r) => [r.id, r.username, r.name, maskEmail(r.email), r.role, r.suspended, r.emailVerifiedAt ?? "", r.createdAt].map(esc).join(","))].join("\n");
  await writeAudit(actor, "admin.user.export", "users", `${rows.length} rows ${JSON.stringify(f).slice(0, 300)}`, via);
  return { csv, rows: rows.length };
}

export const bulkInput = z.object({ ids: z.array(z.string().min(1).max(100)).min(1).max(100), action: z.enum(["suspend", "unsuspend", "signout"]), reason: z.string().trim().min(5).max(500) });
/** Bulk suspend / unsuspend / sign-out: each user goes through the single-user service (own transaction + audit). */
export async function bulk(actor: Actor, input: z.infer<typeof bulkInput>, via = "console") {
  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const id of new Set(input.ids)) {
    try {
      if (input.action === "signout") await signOutEverywhere(actor, id, `[bulk] ${input.reason}`, via);
      else await setSuspended(actor, id, input.action === "suspend", `[bulk] ${input.reason}`, via);
      results.push({ id, ok: true });
    } catch (e) {
      results.push({ id, ok: false, error: (e as Error).message });
    }
  }
  return { ok: results.every((r) => r.ok), results };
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
  const [lastSession, subscriptions, audience, purchases, tips, reportsAgainst, audits, slack, ageLock, suspension] = await Promise.all([
    db.session.findFirst({ where: { userId: id }, orderBy: { createdAt: "desc" }, select: { createdAt: true, expiresAt: true } }),
    db.subscription.findMany({ where: { subscriberId: id }, take: 20, orderBy: { createdAt: "desc" }, select: { id: true, status: true, priceCents: true, currency: true, currentPeriodEnd: true, renew: true, creator: { select: { username: true } } } }),
    db.subscription.count({ where: { creatorId: id, status: "ACTIVE" } }),
    db.postPurchase.findMany({ where: { userId: id }, take: 20, orderBy: { createdAt: "desc" }, select: { id: true, amountCents: true, currency: true, status: true, createdAt: true } }),
    db.tip.count({ where: { senderId: id } }),
    db.report.count({ where: { targetType: "USER", targetId: id } }),
    db.auditLog.findMany({ where: { targetId: id }, orderBy: { createdAt: "desc" }, take: 20, include: { actor: { select: { username: true } } } }),
    db.slackIdentity.count({ where: { userId: id } }),
    datingAgeLock(id).catch(() => null),
    u.suspended ? db.suspension.findFirst({ where: { userId: id, liftedAt: null }, orderBy: { createdAt: "desc" }, select: { reason: true, createdAt: true, actorId: true, appeal: true, appealedAt: true, decision: true } }) : null,
  ]);
  // Who suspended the account and why, so staff see it before lifting it. The appeal is the member's own words.
  const by = suspension?.actorId ? await db.user.findUnique({ where: { id: suspension.actorId }, select: { username: true } }) : null;
  return {
    user: masked(u), lastSession, entitlements: { subscriptions, purchases, tips, activeSubscribers: audience }, reportsAgainst, audits, slackLinks: slack,
    // OD-1: set when the member gave an under-18 birth date in dating; MODERATOR+ can lift it after review.
    datingAgeLockedAt: ageLock || null,
    suspension: suspension ? { reason: suspension.reason, since: suspension.createdAt, by: by?.username ?? null, appeal: suspension.appeal, appealedAt: suspension.appealedAt, decision: suspension.decision } : null,
  };
}

async function target(id: string) {
  const u = await db.user.findUnique({ where: { id }, select: { id: true, username: true, role: true, staffRole: true, suspended: true, deletionRequestedAt: true, deletedAt: true } });
  if (!u) throw new HttpError(404, "User not found.");
  return u;
}

export async function setSuspended(actor: Actor, id: string, suspended: boolean, reason = "", via = "console") {
  notSelf(actor, id);
  const u = await target(id);
  // A staff account can only be suspended by an OWNER (a moderator must not lock out their own admins).
  if (u.role === "ADMIN" && (actor.staffRole ?? "ADMIN") !== "OWNER") throw new HttpError(403, "Only an owner can change a staff suspension.");
  await audited(actor, suspended ? "admin.user.suspend" : "admin.user.unsuspend", id, via, async (tx) => {
    // Pending self-deletion: the account stays hidden; the admin decision is remembered for a later restore.
    await tx.user.update({
      where: { id, role: u.role, deletedAt: null, deletionRequestedAt: u.deletionRequestedAt },
      data: u.deletionRequestedAt && !u.deletedAt ? { suspended: true, suspendedBeforeDeletion: suspended } : { suspended },
    });
    if (suspended) {
      await tx.session.deleteMany({ where: { userId: id } });
      if (!u.suspended || u.deletionRequestedAt) await recordSuspension(tx, id, reason.replace(/^\[bulk\] /, ""), actor.id);
    } else await liftSuspensions(tx, id);
  }, `@${u.username} ${reason}`.trim());
  if (suspended) notifySecurity("Account suspended (sessions revoked)", { user: u.id, by: `@${actor.username}`, via });
  return { ok: true };
}

/**
 * Moderation without a suspension: removes a member's profile photo and the free text others see (display name back
 * to the handle, bio, headline, company, profession, creator bio). The photo file stays for the audit trail.
 */
export async function clearProfile(actor: Actor, id: string, reason = "", via = "console") {
  notSelf(actor, id);
  const u = await target(id);
  if (u.role === "ADMIN" && (actor.staffRole ?? "ADMIN") !== "OWNER") throw new HttpError(403, "Only an owner can change a staff profile.");
  await audited(actor, "admin.user.clear-profile", id, via, async (tx) => {
    await tx.user.update({ where: { id }, data: { avatarId: null, name: u.username } });
    await tx.userProfile.updateMany({ where: { userId: id }, data: { bio: "", headline: "", company: "", profession: "" } });
    await tx.creatorProfile.updateMany({ where: { userId: id }, data: { bio: "", coverId: null } });
  }, `@${u.username} ${reason}`.trim());
  return { ok: true };
}

/** OD-1: lift the dating lock set by an under-18 birth date (e.g. a proven typo), after review. Audited. */
export async function liftDatingAgeLockFor(actor: Actor, id: string, reason = "", via = "console") {
  notSelf(actor, id);
  const u = await target(id);
  if (!(await liftDatingAgeLock(id))) throw new HttpError(409, "This member's dating is not locked.");
  await writeAudit(actor, "admin.user.dating-age-unlock", id, `@${u.username} ${reason}`.trim(), via);
  return { ok: true };
}

export async function signOutEverywhere(actor: Actor, id: string, reason = "", via = "console") {
  const u = await target(id);
  const count = await audited(actor, "admin.user.signout", id, via, async (tx) => (await tx.session.deleteMany({ where: { userId: id } })).count, (n) => `@${u.username}: ${n} sessions ${reason}`.trim());
  return { ok: true, sessions: count };
}

/**
 * Account role. Granting or removing ADMIN (staff access) and changing a staff tier need staff.manage (OWNER);
 * the caller checks that. New staff start at the least-privileged tier unless one is given.
 */
export async function setRole(actor: Actor, id: string, role: "SUBSCRIBER" | "CREATOR" | "ADMIN", reason = "", via = "console", staffRole: StaffRole | null = null) {
  notSelf(actor, id);
  const u = await target(id);
  if ((role === "ADMIN" || u.role === "ADMIN") && actor.staffRole !== "OWNER") throw new HttpError(403, "Only an owner can change staff access.");
  const tier = role === "ADMIN" ? (staffRole ?? (u.role === "ADMIN" ? (u.staffRole ?? "ADMIN") : null) ?? "SUPPORT") : null;
  if (u.role === role && u.staffRole === tier) return { ok: true, unchanged: true };
  const from = u.role === "ADMIN" ? `ADMIN/${u.staffRole ?? "ADMIN"}` : u.role;
  const to = tier ? `ADMIN/${tier}` : role;
  await audited(actor, "admin.user.role", id, via, async (tx) => {
    await tx.user.update({ where: { id, role: u.role, staffRole: u.staffRole }, data: { role, staffRole: tier } });
    if (role === "SUBSCRIBER")
      await tx.subscription.updateMany({ where: { creatorId: id, status: { in: ["ACTIVE", "CANCELED"] } }, data: { renew: false, status: "CANCELED" } });
    if (u.role === "ADMIN" && role !== "ADMIN") await tx.slackIdentity.deleteMany({ where: { userId: id } });
  }, `@${u.username}: ${from} → ${to} ${reason}`.trim());
  notifySecurity("Role changed", { user: u.id, from, to, by: `@${actor.username}`, via });
  return { ok: true };
}

/** True when this role change touches staff access (needs OWNER). */
export async function touchesStaff(id: string, role: string) {
  const u = await db.user.findUnique({ where: { id }, select: { role: true } });
  return role === "ADMIN" || u?.role === "ADMIN";
}

export async function deleteUser(actor: Actor, id: string, reason = "", via = "console") {
  notSelf(actor, id);
  const u = await target(id);
  if (u.role === "ADMIN") throw new HttpError(409, "Demote an admin before deleting it.");
  // SEC-010: same anonymise-and-purge routine as self-service deletion (financial/report rows are kept,
  // anonymised; media objects are deleted from storage), so it no longer fails for real users.
  const r = await purgeUser(id, { actorId: actor.id, reason: `admin @${actor.username} ${reason}`.trim() });
  await writeAudit(actor, "admin.user.delete", id, `@${u.username} ${reason}${r.mediaFailed.length ? ` (${r.mediaFailed.length} media objects left)` : ""}`.trim(), via);
  notifySecurity("Account deleted", { user: u.id, by: `@${actor.username}`, via });
  return { ok: true };
}

/** Entitlements: cancel a creator subscription held by this user (no refund; refunds are in Billing). */
export async function revokeSubscription(actor: Actor, subscriptionId: string, reason = "", via = "console") {
  const s = await db.subscription.findUnique({ where: { id: subscriptionId }, select: { id: true, subscriberId: true, status: true } });
  if (!s) throw new HttpError(404, "Subscription not found.");
  await audited(actor, "admin.entitlement.revoke", s.subscriberId, via, (tx) => tx.subscription.update({ where: { id: s.id }, data: { status: "CANCELED", renew: false } }), `subscription ${s.id} (${s.status} → CANCELED) ${reason}`.trim());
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
      ...masked(r),
      slackLinks: slack.find((s) => s.userId === r.id)?._count ?? 0,
      lastAction: last.find((l) => l.actorId === r.id)?._max.createdAt ?? null,
      actions: last.find((l) => l.actorId === r.id)?._count ?? 0,
    })),
  };
}
