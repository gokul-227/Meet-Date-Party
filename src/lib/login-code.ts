// Passwordless sign-in with one-time email codes.
import { randomInt, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { assert, hash, HttpError } from "./security";
import { uniqueUsername } from "./oauth";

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

/** Client IP behind Render's proxy (first X-Forwarded-For hop), for rate limiting only. */
export function clientIp(req: Request) {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local"
  );
}

/**
 * Issues a code unless one was sent in the last 60 s. Returns the seconds until another can be requested
 * and the code to mail (null while cooling down). Same behaviour whether or not the account exists.
 */
export async function issueCode(email: string) {
  const emailHash = emailKey(email);
  const now = Date.now();
  const recent = await db.loginCode.findFirst({
    where: { emailHash, createdAt: { gt: new Date(now - RESEND_COOLDOWN_SECONDS * 1000) } },
    orderBy: { createdAt: "desc" },
  });
  if (recent)
    return {
      code: null,
      resendIn: Math.max(1, Math.ceil((recent.createdAt.getTime() + RESEND_COOLDOWN_SECONDS * 1000 - now) / 1000)),
    };
  const code = newCode();
  await db.$transaction([
    // Only the newest code is valid.
    db.loginCode.updateMany({ where: { emailHash, usedAt: null }, data: { usedAt: new Date() } }),
    db.loginCode.create({
      data: { emailHash, codeHash: codeHash(email, code), expiresAt: new Date(now + CODE_TTL_MINUTES * 60000) },
    }),
    // Housekeeping: drop long-expired rows.
    db.loginCode.deleteMany({ where: { expiresAt: { lt: new Date(now - 86400000) } } }),
  ]);
  return { code, resendIn: RESEND_COOLDOWN_SECONDS };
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
    assert(!existing.suspended, 403, "This account is suspended.");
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
