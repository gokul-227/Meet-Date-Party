// Passwordless sign-in with one-time email codes.
import { randomInt, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { assert, hash, HttpError } from "./security";
import { uniqueUsername } from "./oauth";
import { suspendedError } from "./suspensions";

export const CODE_TTL_MINUTES = 10;
export const CODE_MAX_ATTEMPTS = 5;
export const RESEND_COOLDOWN_SECONDS = 60;

export const newCode = () => randomInt(0, 1_000_000).toString().padStart(6, "0");
export const emailKey = (email: string) => hash("login-email:" + email.trim().toLowerCase());
/** Bound to the address so a leaked hash table cannot be replayed against another account. */
export const codeHash = (email: string, code: string) =>
  hash(`login-code:${email.trim().toLowerCase()}:${code}`);

export function sameHash(a: string, b: string) {
  const x = Buffer.from(a, "hex"),
    y = Buffer.from(b, "hex");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

/**
 * Client IP for rate limiting only (SEC-006). Production sits behind Cloudflare Tunnel, which sets
 * cf-connecting-ip itself, so only that header is trusted. X-Forwarded-For / X-Real-IP are client-controlled
 * unless a proxy we run overwrites them, so they are read only when TRUST_PROXY=1 (or "true").
 */
export function clientIp(req: Request) {
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf.slice(0, 64);
  if (["1", "true"].includes((process.env.TRUST_PROXY ?? "").toLowerCase())) {
    const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip")?.trim();
    if (fwd) return fwd.slice(0, 64);
  }
  return "unknown";
}

/**
 * Rate-limit buckets for the email-code sign-in (SEC-014). The tight limit is per email+IP so an attacker cannot
 * lock a victim out from another address; a per-IP limit stops spraying many emails; a higher per-email ceiling
 * still caps distributed abuse of one inbox. Returns [key, max, windowSeconds] tuples for rateLimit().
 */
export function loginRateLimits(kind: "code" | "verify", email: string, ip: string): Array<[string, number, number]> {
  const e = email.trim().toLowerCase();
  if (kind === "code")
    return [
      ["login-code-ip:" + hash(ip), 30, 3600],
      ["login-code-email-ip:" + hash(e + "|" + ip), 5, 3600],
      ["login-code-email:" + hash(e), 20, 3600],
    ];
  return [
    ["login-verify-ip:" + hash(ip), 60, 900],
    ["login-verify-email-ip:" + hash(e + "|" + ip), 20, 900],
    ["login-verify-email:" + hash(e), 60, 900],
  ];
}

/** Per-client mutation buckets (SEC-001/SEC-011), used by the API router; see mutationRateLimit there. */
export function mutationBuckets(userId: string | null, ip: string): Array<[string, number, number]> {
  return [
    [userId ? "mutation-user:" + userId : "mutation-ip:" + hash(ip), userId ? 120 : 60, 60],
    ["mutation-global", 5000, 60],
  ];
}
/**
 * Issues a code unless one was sent in the last 60 s. Returns the seconds until another can be requested
 * and the code to mail (null while cooling down). Same behaviour whether or not the account exists.
 */
export async function issueCode(email: string) {
  const emailHash = emailKey(email);
  return db.$transaction(async tx => {
    // Serialize the cooldown check and replacement even for the first code.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${emailHash}, 0))`;
    const now = Date.now();
    // The cooldown is for a code still on its way or used up by wrong guesses; one that already signed the
    // person in does not hold back the next sign-in. The rate limits on the route still apply.
    const recent = await tx.loginCode.findFirst({
      where: {
        emailHash,
        createdAt: { gt: new Date(now - RESEND_COOLDOWN_SECONDS * 1000) },
        OR: [{ usedAt: null }, { attempts: { gte: CODE_MAX_ATTEMPTS } }],
      },
      orderBy: { createdAt: "desc" },
    });
    if (recent)
      return {
        code: null,
        resendIn: Math.max(1, Math.ceil((recent.createdAt.getTime() + RESEND_COOLDOWN_SECONDS * 1000 - now) / 1000)),
      };
    const code = newCode();
    await tx.loginCode.updateMany({ where: { emailHash, usedAt: null }, data: { usedAt: new Date() } });
    await tx.loginCode.create({
      data: { emailHash, codeHash: codeHash(email, code), expiresAt: new Date(now + CODE_TTL_MINUTES * 60000) },
    });
    await tx.loginCode.deleteMany({ where: { expiresAt: { lt: new Date(now - 86400000) } } });
    return { code, resendIn: RESEND_COOLDOWN_SECONDS };
  });
}

/** Withdraws a code whose email could not be delivered, so the person can ask again at once. */
export async function revokeCode(email: string, code: string) {
  await db.loginCode.deleteMany({ where: { emailHash: emailKey(email), codeHash: codeHash(email, code), usedAt: null } });
}

const INVALID = "That code is invalid or has expired. Request a new code.";

/** Consumes a code: counts the attempt first, compares in constant time, marks it used on success. */
export async function consumeCode(email: string, code: string) {
  const emailHash = emailKey(email);
  const row = await db.loginCode.findFirst({
    where: { emailHash, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  assert(row, 400, INVALID);
  const counted = await db.loginCode.updateMany({
    where: { id: row.id, usedAt: null, attempts: { lt: CODE_MAX_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (counted.count !== 1) {
    await db.loginCode.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
    throw new HttpError(400, "Too many incorrect attempts. Request a new code.");
  }
  if (!sameHash(codeHash(email, code), row.codeHash)) {
    const left = CODE_MAX_ATTEMPTS - row.attempts - 1;
    if (left <= 0)
      await db.loginCode.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
    throw new HttpError(
      400,
      left > 0
        ? `That code is not correct. ${left} ${left === 1 ? "attempt" : "attempts"} left.`
        : "Too many incorrect attempts. Request a new code.",
    );
  }
  const used = await db.loginCode.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
  assert(used.count === 1, 400, INVALID);
}

/** Existing user (email marked verified) or a new passwordless user pending /complete-profile. */
export async function userForVerifiedEmail(email: string) {
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    assert(
      !(existing.deletionRequestedAt && !existing.deletedAt),
      403,
      "This account is scheduled for deletion. To cancel, restore it at /account/restore.",
    );
    if (existing.suspended) throw await suspendedError(existing.id);
    const user = existing.emailVerifiedAt
      ? existing
      : await db.user.update({ where: { id: existing.id }, data: { emailVerifiedAt: new Date() } });
    return { user, created: false };
  }
  const username = await uniqueUsername(
    email.split("@")[0],
    async (u) => !!(await db.user.findUnique({ where: { username: u } })),
  );
  const user = await db.user.create({
    data: {
      email,
      username,
      name: username,
      ageConfirmedAt: null,
      emailVerifiedAt: new Date(),
      subscriber: { create: {} },
      settings: { create: {} },
    },
  });
  return { user, created: true };
}
