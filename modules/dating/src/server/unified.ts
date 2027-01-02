import "./config.ts";
import pg from "pg";
import type { FastifyRequest } from "fastify";
import { query, transaction } from "./db.ts";
import { randomUUID } from "node:crypto";
import { hash, passwordHash, token, age } from "./security.ts";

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
/** Staff-configured blocked terms of the main app (Admin > Config, moderation.blockedTerms); none when standalone. */
export async function sharedBlockedTerms(): Promise<string[]> {
  if (!unifiedEnabled()) return [];
  // If the setting cannot be read, the built-in first-message terms still apply (first-message.ts).
  const value = await social()
    .query(`SELECT value FROM "PlatformSetting" WHERE key='moderation.blockedTerms'`)
    .then((r) => r.rows[0]?.value, () => null);
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim().length > 0).slice(0, 2000) : [];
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
  staffRole?: string | null;
  /** The session confirmed a staff step-up code in the last 12 hours (src/lib/admin/staff-session.ts). */
  staffFresh?: boolean;
};
/** Same rule as the main app: always on in production, ADMIN_STEP_UP=off turns it off only for local development. */
const staffStepUpRequired = () => process.env.NODE_ENV === "production" || process.env.ADMIN_STEP_UP !== "off";
/** Staff rights here need the same fresh confirmation as the staff console. */
const actsAsStaff = (identity: UnifiedIdentity) =>
  identity.role === "ADMIN" && (!staffStepUpRequired() || identity.staffFresh === true);
export async function sharedIdentity(
  r: FastifyRequest,
): Promise<UnifiedIdentity> {
  const sid = r.cookies.fo_session;
  if (!sid) reject(401, "Please sign in to Meet-Date-Party");
  const user = (
    await social().query(
      `SELECT u.id,u.email,u.name,u.role,u."emailVerifiedAt",to_jsonb(u)->>'staffRole' AS "staffRole",COALESCE(((to_jsonb(s)->>'staffVerifiedAt')::timestamp AT TIME ZONE 'UTC') BETWEEN now() - interval '12 hours' AND now() + interval '1 minute',false) AS "staffFresh" FROM "Session" s JOIN "User" u ON u.id=s."userId" WHERE s."tokenHash"=$1 AND s."expiresAt">now() AND NOT u.suspended AND u."ageConfirmedAt" IS NOT NULL`,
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
  // Blocks made in the social app apply here before any handler runs.
  await syncSharedBlocks(user.id, identity.id);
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
    // The stored role follows the shared account; admin rights in this request also need a fresh staff confirmation.
    role: role === "admin" && !actsAsStaff(identity) ? "user" : role,
    email: identity.email,
    unified_user_id: identity.id,
    unified: true,
  };
}
/** Linked dating account that is pending deletion (grace period running), or null. */
async function pendingDeletion(foUserId: string) {
  return (
    await query(
      "SELECT u.id,u.deletion_scheduled_for FROM identity_links l JOIN users u ON u.id=l.dating_user_id WHERE l.fo_user_id=$1 AND u.deletion_requested_at IS NOT NULL AND u.purged_at IS NULL AND u.deletion_scheduled_for>now()",
      [foUserId],
    )
  ).rows[0] as { id: string; deletion_scheduled_for: Date } | undefined;
}
/** POST /unified/restore: cancel a pending dating-profile deletion from the signed-in shared account. */
export async function unifiedRestore(r: FastifyRequest, restore: (datingUserId: string) => Promise<boolean>) {
  const identity = await sharedIdentity(r);
  const p = await pendingDeletion(identity.id);
  if (!p || !(await restore(p.id))) reject(409, "There is no pending deletion for your dating profile");
  return { ok: true };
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
    const p = link ? await pendingDeletion(identity.id) : undefined;
    if (p) reject(410, "Your dating profile is scheduled for deletion. Restore it from the dating page to keep it.");
    if (link) reject(403, "Your dating profile is suspended");
    reject(409, "Complete your dating profile setup first");
  }
  return user;
}
const STAFF_TIERS = ["SUPPORT", "MODERATOR", "ADMIN", "OWNER"] as const;
export type StaffTier = (typeof STAFF_TIERS)[number];
/**
 * Staff of the main app act here with their main account: moderating must not depend on having a personal dating
 * profile. `id` is the dating user when there is one, else null (the moderation tables allow that; staffLog() records
 * the main account). Tiers follow src/lib/admin/permissions.ts, where staff without a tier count as ADMIN.
 */
export async function staffUser(r: FastifyRequest, need: StaffTier) {
  const identity = await sharedIdentity(r);
  if (identity.role !== "ADMIN") reject(403, "Administrator access required");
  if (!actsAsStaff(identity)) reject(403, "Confirm it’s you first: reload the staff console and enter the code we email you.");
  const tier = (identity.staffRole ?? "ADMIN") as StaffTier;
  if (STAFF_TIERS.indexOf(tier) < STAFF_TIERS.indexOf(need)) reject(403, "Your staff role does not allow this.");
  return {
    ...((await mapped(identity)) ?? { id: null as string | null }),
    role: "admin",
    unified: true,
    unified_user_id: identity.id,
  };
}
/** Member of the dating area, or staff without a dating profile. Only for reading photos that wait for review. */
export async function memberOrStaff(r: FastifyRequest) {
  try {
    return await unifiedUser(r);
  } catch (e) {
    if (![403, 409, 410].includes((e as { statusCode?: number }).statusCode ?? 0)) throw e;
    return staffUser(r, "SUPPORT").catch(() => {
      throw e;
    });
  }
}
/** Dating moderation shows in the main audit log too, under the name of the staff member who did it. */
export async function staffLog(u: { unified_user_id?: string }, action: string, target: string, detail = "") {
  if (!unifiedEnabled() || !u.unified_user_id) return;
  await social()
    .query(`INSERT INTO "AuditLog"(id,"actorId",action,"targetId",detail,"createdAt","updatedAt") VALUES($1,$2,$3,$4,$5,now(),now())`, [
      "dlog_" + randomUUID().replaceAll("-", ""),
      u.unified_user_id,
      "admin.dating." + action,
      target,
      detail.slice(0, 500),
    ])
    .catch((e: Error) => console.error("dating staff log failed", e.message));
}
export async function unifiedBootstrap(r: FastifyRequest) {
  const identity = await sharedIdentity(r),
    user = await mapped(identity);
  const pending = user ? undefined : await pendingDeletion(identity.id);
  const locked = !user && !pending && (await ageLocked(identity.id));
  if (
    !user &&
    !pending &&
    (
      await query("SELECT 1 FROM identity_links WHERE fo_user_id=$1", [
        identity.id,
      ])
    ).rowCount
  )
    reject(403, "Your dating profile is suspended");
  return {
    enrollmentRequired: !user && !pending,
    // Under-18 lock (OD-1): the client shows AGE_LOCK_MESSAGE instead of the birth-date form.
    ageLocked: locked ? AGE_LOCK_MESSAGE : null,
    // Grace period running: the client offers "Restore my dating profile" (POST /unified/restore).
    pendingDeletion: pending ? { scheduledFor: pending.deletion_scheduled_for } : null,
    datingUserId: user?.id ?? null,
    account: {
      id: identity.id,
      name: identity.name,
      email: identity.email,
      emailVerified: Boolean(identity.emailVerifiedAt),
    },
  };
}
export const AGE_LOCK_MESSAGE =
  "Dating on Meet-Date-Party is only for adults aged 18 and over. If you entered your birth date by mistake, contact contact@meet-date-party.com.";
/** True when an under-18 birth date locked dating for this shared account (owner decision OD-1). */
export async function ageLocked(foUserId: string) {
  return Boolean((await query("SELECT 1 FROM age_gate_locks WHERE fo_user_id=$1", [foUserId])).rowCount);
}
/** The first word of an account name, for the dating profile's first name. */
export function firstName(name: string | null | undefined) {
  return (name ?? "").trim().split(/\s+/)[0].slice(0, 60);
}
export async function enrollUnified(r: FastifyRequest, dob: string) {
  const identity = await sharedIdentity(r);
  if ((await query("SELECT 1 FROM identity_links WHERE fo_user_id=$1", [identity.id])).rowCount)
    reject(409, "A dating profile is already linked to this account");
  if (await ageLocked(identity.id)) reject(403, AGE_LOCK_MESSAGE);
  const years = age(dob);
  // A plausible minor's date (13-17) locks the account: retrying with an older date must not work. Dates that give
  // 0-12 or over 100 are most likely typos (today's date, a wrong year) and only ask to check the date.
  if (Number.isInteger(years) && years >= 13 && years < 18) {
    await query("INSERT INTO age_gate_locks(fo_user_id) VALUES($1) ON CONFLICT DO NOTHING", [identity.id]);
    reject(403, AGE_LOCK_MESSAGE);
  }
  if (!Number.isInteger(years) || years < 18 || years > 100)
    reject(400, "Please check your date of birth. Dating is available to adults aged 18 and over.");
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
    // The dating profile asks for a first name and shows it to strangers: start from the first word of the account
    // name, never the full name. The member can change it in the set-up.
    await q("INSERT INTO profiles(user_id,name) VALUES($1,$2)", [
      u.id,
      firstName(identity.name),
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

// ---- Unified blocks (migration 005) ----------------------------------------------------------------------------
type Pair = { actor: string; target: string };
const key = (p: Pair) => p.actor + ">" + p.target;
/**
 * Reconcile the dating `blocks` rows of one linked user with the shared "UserBlock" table, both directions.
 * Only pairs where both people have linked accounts are touched; dating-only accounts keep local blocks.
 * 1. local rows never synced (NULL shared_synced_at) are written to "UserBlock" (backfill of dating blocks);
 * 2. "UserBlock" rows missing locally are inserted (blocks made in the social app) and end any match;
 * 3. local rows that were synced but are gone from "UserBlock" were unblocked in the social app and are removed.
 */
export async function syncSharedBlocks(datingUserId: string, foUserId: string) {
  if (!unifiedEnabled()) return;
  const shared = (
    await social().query(
      `SELECT "blockerId" AS a,"blockedId" AS b FROM "UserBlock" WHERE "blockerId"=$1 OR "blockedId"=$1`,
      [foUserId],
    )
  ).rows as { a: string; b: string }[];
  const local = (
    await query(
      `SELECT b.actor_id,b.target_id,b.shared_synced_at,la.fo_user_id AS fa,lt.fo_user_id AS ft FROM blocks b
       JOIN identity_links la ON la.dating_user_id=b.actor_id JOIN identity_links lt ON lt.dating_user_id=b.target_id
       WHERE b.actor_id=$1 OR b.target_id=$1`,
      [datingUserId],
    )
  ).rows as { actor_id: string; target_id: string; shared_synced_at: Date | null; fa: string; ft: string }[];
  const others = [...new Set(shared.map((r) => (r.a === foUserId ? r.b : r.a)))];
  const links = new Map<string, string>(
    others.length
      ? (
          await query("SELECT fo_user_id,dating_user_id FROM identity_links WHERE fo_user_id=ANY($1::text[])", [others])
        ).rows.map((r) => [r.fo_user_id, r.dating_user_id])
      : [],
  );
  links.set(foUserId, datingUserId);
  const sharedKeys = new Set(shared.map((r) => key({ actor: r.a, target: r.b })));
  const localKeys = new Set(local.map((r) => key({ actor: r.fa, target: r.ft })));
  for (const r of local) {
    const k = key({ actor: r.fa, target: r.ft });
    if (!r.shared_synced_at) {
      await insertShared(r.fa, r.ft);
      await query("UPDATE blocks SET shared_synced_at=now() WHERE actor_id=$1 AND target_id=$2", [r.actor_id, r.target_id]);
    } else if (!sharedKeys.has(k)) {
      await query("DELETE FROM blocks WHERE actor_id=$1 AND target_id=$2", [r.actor_id, r.target_id]);
    }
  }
  for (const r of shared) {
    if (localKeys.has(key({ actor: r.a, target: r.b }))) continue;
    const actor = links.get(r.a),
      target = links.get(r.b);
    if (!actor || !target || actor === target) continue;
    await query(
      "INSERT INTO blocks(actor_id,target_id,shared_synced_at) VALUES($1,$2,now()) ON CONFLICT(actor_id,target_id) DO UPDATE SET shared_synced_at=now()",
      [actor, target],
    );
    await query(
      "UPDATE matches SET status='blocked',ended_at=now() WHERE user_a=least($1::uuid,$2::uuid) AND user_b=greatest($1::uuid,$2::uuid) AND status='active'",
      [actor, target],
    );
  }
}
async function insertShared(blocker: string, blocked: string) {
  await social().query(
    `INSERT INTO "UserBlock"(id,"blockerId","blockedId","createdAt","updatedAt") VALUES($1,$2,$3,now(),now()) ON CONFLICT("blockerId","blockedId") DO NOTHING`,
    ["dblk_" + randomUUID().replaceAll("-", ""), blocker, blocked],
  );
}
async function foIds(a: string, b: string) {
  const rows = (
    await query("SELECT fo_user_id,dating_user_id FROM identity_links WHERE dating_user_id=ANY($1::uuid[])", [[a, b]])
  ).rows;
  const fa = rows.find((r) => r.dating_user_id === a)?.fo_user_id,
    fb = rows.find((r) => r.dating_user_id === b)?.fo_user_id;
  return fa && fb ? ([fa, fb] as const) : null;
}
/** A block made in dating: write it to "UserBlock" too, so the social app enforces it. */
export async function shareBlock(actor: string, target: string) {
  if (!unifiedEnabled()) return;
  const ids = await foIds(actor, target);
  if (!ids) return;
  await insertShared(ids[0], ids[1]);
  await query("UPDATE blocks SET shared_synced_at=now() WHERE actor_id=$1 AND target_id=$2", [actor, target]);
}
/** An unblock in dating removes the shared row as well (only the actor's own block). */
export async function shareUnblock(actor: string, target: string) {
  if (!unifiedEnabled()) return;
  const ids = await foIds(actor, target);
  if (!ids) return;
  await social().query(`DELETE FROM "UserBlock" WHERE "blockerId"=$1 AND "blockedId"=$2`, [ids[0], ids[1]]);
}
/** One-off backfill of every linked account (both directions). Safe to re-run. */
export async function backfillSharedBlocks() {
  let n = 0;
  for (const l of (await query("SELECT fo_user_id,dating_user_id FROM identity_links")).rows) {
    await syncSharedBlocks(l.dating_user_id, l.fo_user_id);
    n++;
  }
  return n;
}

// ---- Dating notifications in the main bell ---------------------------------------------------------------------
/** `text` and `href`: an account update about the member themself (photo check, verification, membership). */
export type BellContext = { peer?: string; conversationId?: string; text?: string; href?: string };
const plural = (n: number) => (n === 1 ? "1 new message" : `${n} new messages`);
/**
 * Copy a dating like, match or message into the main "Notification" table so it shows in the shared bell
 * (owner decisions 2026-12-06): likes stay anonymous ("Someone liked you"), matches name the person, and messages
 * are grouped into one unread item per conversation ("3 new messages from Alex"). Additive and best effort: dating's
 * own notification and delivery are unchanged and a failure here never fails the dating request. Runs after the
 * current tick so the dating transaction commits first.
 */
export function mirrorToBell(datingUserId: string, kind: string, ctx: BellContext = {}) {
  if (!unifiedEnabled() || !["like", "match", "message", "account"].includes(kind)) return Promise.resolve();
  return new Promise<void>((resolve) =>
    setImmediate(async () => {
      try {
        const link = (await query("SELECT fo_user_id FROM identity_links WHERE dating_user_id=$1", [datingUserId])).rows[0];
        if (!link) return;
        const name =
          (ctx.peer && (await query("SELECT name FROM profiles WHERE user_id=$1", [ctx.peer])).rows[0]?.name) || "your match";
        const insert = (type: string, text: string, href: string) =>
          social().query(
            `INSERT INTO "Notification"(id,"userId",type,text,href,"createdAt","updatedAt") VALUES($1,$2,$3,$4,$5,now(),now())`,
            ["dnot_" + randomUUID().replaceAll("-", ""), link.fo_user_id, type, text, href],
          );
        if (kind === "like") await insert("dating_like", "Dating: Someone liked you", "/dating/likes");
        else if (kind === "account") {
          if (ctx.text) await insert("dating_account", "Dating: " + ctx.text, ctx.href || "/dating/profile");
        }
        else if (kind === "match") await insert("dating_match", `Dating: You matched with ${name}`, "/dating/matches");
        else {
          const href = ctx.conversationId ? "/dating/messages/" + ctx.conversationId : "/dating/messages";
          await transactionOnSocial(async (q) => {
            // Serialise per person and conversation so concurrent messages count correctly.
            await q("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", ["bell:" + link.fo_user_id + href]);
            const open = (
              await q(
                `SELECT id,text FROM "Notification" WHERE "userId"=$1 AND type='dating_message' AND href=$2 AND "readAt" IS NULL ORDER BY "createdAt" DESC LIMIT 1`,
                [link.fo_user_id, href],
              )
            ).rows[0];
            const n = open ? Number(/(\d+) new message/.exec(open.text)?.[1] ?? 1) + 1 : 1;
            const text = `Dating: ${plural(n)} from ${name}`;
            if (open)
              await q(`UPDATE "Notification" SET text=$2,"createdAt"=now(),"updatedAt"=now() WHERE id=$1`, [open.id, text]);
            else
              await q(
                `INSERT INTO "Notification"(id,"userId",type,text,href,"createdAt","updatedAt") VALUES($1,$2,'dating_message',$3,$4,now(),now())`,
                ["dnot_" + randomUUID().replaceAll("-", ""), link.fo_user_id, text, href],
              );
          });
        }
      } catch (e) {
        console.error("dating bell mirror failed", (e as Error).message);
      } finally {
        resolve();
      }
    }),
  );
}
async function transactionOnSocial<T>(fn: (q: (sql: string, params?: unknown[]) => Promise<pg.QueryResult>) => Promise<T>) {
  const c = await social().connect();
  try {
    await c.query("BEGIN");
    const r = await fn((sql, params) => c.query(sql, params));
    await c.query("COMMIT");
    return r;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
