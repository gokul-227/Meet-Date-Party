// Linking a Slack user to an ADMIN account, and resolving one per request (mirrors RAP identity.py).
import { createHash, randomInt } from "node:crypto";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

const minutes = () => {
  const v = Number(process.env.SLACK_LINK_CODE_MINUTES);
  return Number.isFinite(v) && v > 0 ? v : 15;
};

export const hashCode = (code: string) => createHash("sha256").update(code.trim().toUpperCase().replace(/-/g, "")).digest("hex");

// SEC-007: /mdp has no per-command permission map, so only ADMIN and OWNER tiers may use it (not SUPPORT/MODERATOR).
export const isStaff = (u: (Pick<User, "role" | "suspended"> & { staffRole?: User["staffRole"] }) | null | undefined): u is User =>
  !!u && !u.suspended && u.role === "ADMIN" && (u.staffRole == null || u.staffRole === "ADMIN" || u.staffRole === "OWNER");

/** A fresh one-time code for `userId`; older unused codes of theirs are dropped. */
export async function createLinkCode(userId: string) {
  await db.slackLinkCode.deleteMany({ where: { userId, usedAt: null } });
  const raw = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  const expiresAt = new Date(Date.now() + minutes() * 60_000);
  await db.slackLinkCode.create({ data: { codeHash: hashCode(raw), userId, expiresAt } });
  return { code: `${raw.slice(0, 4)}-${raw.slice(4)}`, expiresAt };
}

/** Links the Slack user to the code's admin account. null when the code is unknown, used, expired or not staff. */
export async function redeem(code: string, slackUserId: string, teamId: string, username: string | null) {
  const row = await db.slackLinkCode.findUnique({ where: { codeHash: hashCode(code) } });
  if (!row || row.usedAt || row.expiresAt < new Date()) return null;
  const user = await db.user.findUnique({ where: { id: row.userId } });
  if (!isStaff(user)) return null;
  const used = await db.slackLinkCode.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
  if (used.count !== 1) return null; // raced: single use
  await db.slackIdentity.upsert({
    where: { slackUserId },
    create: { slackUserId, slackTeamId: teamId, slackUsername: username, userId: user.id },
    update: { slackTeamId: teamId, slackUsername: username, userId: user.id },
  });
  return user;
}

/** The active admin this Slack user is linked to, else null (unlinked, suspended, demoted, other workspace). */
export async function resolve(slackUserId: string, teamId?: string) {
  const ident = await db.slackIdentity.findUnique({ where: { slackUserId } });
  if (!ident) return null;
  if (teamId && ident.slackTeamId && ident.slackTeamId !== teamId) return null;
  const user = await db.user.findUnique({ where: { id: ident.userId } });
  if (!isStaff(user)) return null;
  await db.slackIdentity.update({ where: { id: ident.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  return user;
}

export async function unlink(slackUserId: string) {
  return (await db.slackIdentity.deleteMany({ where: { slackUserId } })).count > 0;
}

export const identitiesOf = (userId: string) => db.slackIdentity.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
