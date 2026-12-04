import "./config.ts";
import pg from "pg";
import bcrypt from "bcryptjs";
import type { FastifyRequest } from "fastify";
import { query, transaction } from "./db.ts";
import { hash, passwordHash, passwordValid, token, age } from "./security.ts";

/** Creator/social sessions remain the only login authority in merged mode. */
export const unifiedEnabled = () => Boolean(process.env.UNIFIED_DATABASE_URL);
let sharedPool: pg.Pool | undefined;
function social() {
  if (!process.env.UNIFIED_DATABASE_URL)
    throw new Error("Unified identity is not configured");
  return (sharedPool ??= new pg.Pool({
    connectionString: process.env.UNIFIED_DATABASE_URL,
    max: 5,
  }));
}
export async function closeUnifiedPool() {
  await sharedPool?.end();
  sharedPool = undefined;
}
function reject(statusCode: number, message: string): never {
  throw Object.assign(new Error(message), { statusCode });
}
export type UnifiedIdentity = {
  id: string;
  email: string;
  name: string;
  role: string;
  emailVerifiedAt: Date | null;
  passwordHash: string | null;
};
export async function sharedIdentity(
  r: FastifyRequest,
): Promise<UnifiedIdentity> {
  const sid = r.cookies.fo_session;
  if (!sid) reject(401, "Please sign in to Meet-Date-Party");
  const user = (
    await social().query(
      `SELECT u.id,u.email,u.name,u.role,u."emailVerifiedAt",u."passwordHash" FROM "Session" s JOIN "User" u ON u.id=s."userId" WHERE s."tokenHash"=$1 AND s."expiresAt">now() AND NOT u.suspended AND u."ageConfirmedAt" IS NOT NULL`,
      [hash(sid)],
    )
  ).rows[0];
  if (!user) reject(401, "Your Meet-Date-Party session has ended");
  return user;
}
async function mapped(identity: UnifiedIdentity) {
  const user = (
    await query(
      `SELECT u.* FROM identity_links l JOIN users u ON u.id=l.dating_user_id WHERE l.fo_user_id=$1 AND u.status='active'`,
      [identity.id],
    )
  ).rows[0];
  if (!user) return null;
  // Shared role and verification are authoritative; a dating suspension stays local.
  const verified = Boolean(identity.emailVerifiedAt),
    role = identity.role === "ADMIN" ? "admin" : "user";
  if (user.email_verified !== verified || user.role !== role) {
    await query("UPDATE users SET email_verified=$1,role=$2 WHERE id=$3", [
      verified,
      role,
      user.id,
    ]);
    user.email_verified = verified;
    user.role = role;
  }
  return {
    ...user,
    email: identity.email,
    unified_user_id: identity.id,
    unified: true,
  };
}
export async function unifiedUser(r: FastifyRequest) {
  const identity = await sharedIdentity(r);
  const user = await mapped(identity);
  if (!user) {
    const link = (
      await query("SELECT 1 FROM identity_links WHERE fo_user_id=$1", [
        identity.id,
      ])
    ).rowCount;
    if (link) reject(403, "Your dating profile is suspended");
    reject(409, "Complete your dating profile setup first");
  }
  return user;
}
export async function unifiedBootstrap(r: FastifyRequest) {
  const identity = await sharedIdentity(r),
    user = await mapped(identity);
  if (
    !user &&
    (
      await query("SELECT 1 FROM identity_links WHERE fo_user_id=$1", [
        identity.id,
      ])
    ).rowCount
  )
    reject(403, "Your dating profile is suspended");
  return {
    enrollmentRequired: !user,
    datingUserId: user?.id ?? null,
    account: {
      id: identity.id,
      name: identity.name,
      email: identity.email,
      emailVerified: Boolean(identity.emailVerifiedAt),
    },
  };
}
export async function enrollUnified(r: FastifyRequest, dob: string) {
  const identity = await sharedIdentity(r);
  if (!Number.isInteger(age(dob)) || age(dob) < 18 || age(dob) > 100)
    reject(400, "Dating is available to adults aged 18 and over");
  return transaction(async (q) => {
    await q("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      "unified:" + identity.id,
    ]);
    if (
      (
        await q("SELECT 1 FROM identity_links WHERE fo_user_id=$1", [
          identity.id,
        ])
      ).rowCount
    )
      reject(409, "A dating profile is already linked to this account");
    const email =
      "social-" + hash(identity.id) + "@identity.meet-date-party.local";
    const u = (
      await q(
        "INSERT INTO users(email,password_hash,dob,email_verified,role) VALUES($1,$2,$3,$4,$5) RETURNING id",
        [
          email,
          passwordHash(token()),
          dob,
          Boolean(identity.emailVerifiedAt),
          identity.role === "ADMIN" ? "admin" : "user",
        ],
      )
    ).rows[0];
    await q("INSERT INTO profiles(user_id,name) VALUES($1,$2)", [
      u.id,
      identity.name,
    ]);
    await q("INSERT INTO discovery_preferences(user_id) VALUES($1)", [u.id]);
    await q(
      "INSERT INTO identity_links(fo_user_id,dating_user_id) VALUES($1,$2)",
      [identity.id, u.id],
    );
    await q(
      "INSERT INTO audit_events(actor_id,action,target_id) VALUES($1,$2,$1)",
      [u.id, "identity.enroll"],
    );
    return { id: u.id, enrollmentRequired: false };
  });
}
/** Both account credentials/active shared session are required; no email auto-merge. */
export async function linkUnified(
  r: FastifyRequest,
  email: string,
  password: string,
) {
  const identity = await sharedIdentity(r);
  const candidate = await transaction(async (q) => {
    await q("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      "unified:" + identity.id,
    ]);
    const candidate = (
      await q(
        "SELECT * FROM users WHERE email=$1 AND status='active' FOR UPDATE",
        [email.toLowerCase()],
      )
    ).rows[0];
    if (!candidate || !passwordValid(password, candidate.password_hash))
      reject(401, "The existing dating account credentials are incorrect");
    if (
      (
        await q(
          "SELECT 1 FROM identity_links WHERE fo_user_id=$1 OR dating_user_id=$2",
          [identity.id, candidate.id],
        )
      ).rowCount
    )
      reject(409, "One of these accounts is already linked");
    await q(
      "INSERT INTO identity_links(fo_user_id,dating_user_id,legacy_linked) VALUES($1,$2,true)",
      [identity.id, candidate.id],
    );
    await q("DELETE FROM user_sessions WHERE user_id=$1", [candidate.id]);
    await q("DELETE FROM auth_tokens WHERE user_id=$1", [candidate.id]);
    await q(
      "INSERT INTO audit_events(actor_id,action,target_id) VALUES($1,$2,$1)",
      [candidate.id, "identity.link"],
    );
    return candidate;
  });
  return { id: candidate.id, enrollmentRequired: false };
}
export async function sharedPasswordValid(r: FastifyRequest, password: string) {
  const identity = await sharedIdentity(r);
  // Passwordless (Google/Microsoft) accounts have no password to re-confirm.
  if (!identity.passwordHash) return false;
  return bcrypt.compare(password, identity.passwordHash);
}
/** Hide/suspend accounts at the shared authority even before their next visit. */
export async function sharedEligibleIds(ids: string[]) {
  if (!unifiedEnabled() || !ids.length) return ids;
  const links = (
    await query(
      "SELECT fo_user_id,dating_user_id FROM identity_links WHERE dating_user_id=ANY($1::uuid[])",
      [ids],
    )
  ).rows;
  if (!links.length) return ids;
  const allowed = new Set(
    (
      await social().query(
        'SELECT id FROM "User" WHERE id=ANY($1::text[]) AND NOT suspended AND "emailVerifiedAt" IS NOT NULL',
        [links.map((x) => x.fo_user_id)],
      )
    ).rows.map((x) => x.id),
  );
  return ids.filter(
    (id) =>
      !links.some((l) => l.dating_user_id === id && !allowed.has(l.fo_user_id)),
  );
}
