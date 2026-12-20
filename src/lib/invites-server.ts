// Server half of invite links: codes, who joined, and recording a referral once at the end of sign-up.
import { randomInt } from "node:crypto";
import { db } from "@/lib/db";
import { INVITE_ALPHABET, isInviteCode } from "@/lib/invites";
import { blockedIds, notify, userCardSelect } from "@/lib/discovery/social-core";

const newCode = () => Array.from({ length: 10 }, () => INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)]).join("");

/** The member's code, created on first use. */
export async function inviteCodeFor(userId: string) {
  const have = await db.inviteCode.findUnique({ where: { userId }, select: { code: true } });
  if (have) return have.code;
  await db.inviteCode.createMany({ data: [{ userId, code: newCode() }], skipDuplicates: true });
  return (await db.inviteCode.findUniqueOrThrow({ where: { userId }, select: { code: true } })).code;
}
/** Replaces the code; links with the old one still open their page but no longer name or credit the member. */
export async function resetInviteCode(userId: string) {
  const code = newCode();
  await db.inviteCode.upsert({ where: { userId }, create: { userId, code }, update: { code, createdAt: new Date() } });
  return code;
}

const activeInviter = { suspended: false, deletedAt: null, deletionRequestedAt: null, ageConfirmedAt: { not: null } } as const;
export const firstName = (name: string) => (name.trim().split(/\s+/)[0] || "A member").slice(0, 30);

/** First name behind a code: the only thing a visitor with the link learns. Null for unknown or inactive codes. */
export async function inviterByCode(code: unknown): Promise<{ id: string; name: string } | null> {
  if (!isInviteCode(code)) return null;
  const row = await db.inviteCode.findFirst({ where: { code, user: activeInviter }, select: { user: { select: { id: true, name: true } } } });
  return row ? { id: row.user.id, name: firstName(row.user.name) } : null;
}

/** People who joined through the member's link, newest first, without blocked, suspended or deleted accounts. */
export async function joinedVia(userId: string) {
  const blocked = await blockedIds(userId);
  const rows = await db.referral.findMany({
    where: { referrerId: userId, referredId: { notIn: [...blocked] }, referred: { suspended: false, deletedAt: null } },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { createdAt: true, referred: { select: userCardSelect } },
  });
  return rows.map((r) => ({ user: r.referred, joinedAt: r.createdAt }));
}

/**
 * Records who invited a new member. Called once, when the sign-up is finished (never for an existing account), and
 * only ever by the server for the account that just signed up. Returns true when a referral was stored.
 */
export async function recordReferral(user: { id: string; name: string }, code: unknown) {
  const inviter = await inviterByCode(code);
  if (!inviter || inviter.id === user.id) return false;
  const { count } = await db.referral.createMany({ data: [{ referrerId: inviter.id, referredId: user.id }], skipDuplicates: true });
  if (!count) return false;
  await notify(inviter.id, "invite", `${user.name} joined with your invite link.`, "/invite");
  return true;
}
