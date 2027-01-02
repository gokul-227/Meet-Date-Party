import { sandboxAllowed, stripeTestKey } from "./launch.ts";
import {unifiedEnabled,unifiedUser,unifiedBootstrap,enrollUnified,sharedEligibleIds,unifiedRestore,shareBlock,shareUnblock,mirrorToBell,staffUser,memberOrStaff,staffLog,type BellContext} from "./unified.ts";
import Fastify, { type FastifyRequest } from "fastify";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import multipart from "@fastify/multipart";
import websocket from "@fastify/websocket";
import staticPlugin from "@fastify/static";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import Stripe from "stripe";
import {
  billingProvider,
  billingMode,
  isAppEvent,
  APP_TAG,
  BILLING_EVENT_TYPES,
  BillingUnavailableError,
  type BillingProvider,
} from "./billing.ts";
import { photoModerator } from "./moderation.ts";
import { requestDatingDeletion, restoreDatingAccount } from "./purge.ts";
import {
  intentionSchema,
  promptsSchema,
  rankByIntent,
  coarseDistance,
  canSendMessage,
  matchState,
  canExtend,
  REPORT_CATEGORIES,
  PROMPTS,
  INTENTIONS,
  GENDER_IDENTITIES,
  ORIENTATIONS,
} from "./features.ts";
import { query, transaction } from "./db.ts";
import { createRealtime } from "./realtime.ts";
import { captureRequestError } from "./sentry.ts";
import { notifyDatingReport } from "./ops-slack.ts";
import { FIRST_MESSAGE_HELD, FIRST_MESSAGE_WARNING, firstMessageHits } from "./first-message.ts";
import {
  hash,
  token,
  age,
  distance,
} from "./security.ts";
const origin = process.env.APP_ORIGIN || "http://127.0.0.1:5179";
/** The staff console runs on its own host, so its requests carry that origin. Accepted for /admin/ routes only. */
const staffOrigin = (() => {
  const u = new URL(origin);
  u.hostname = process.env.ADMIN_HOST || "admin.meet-date-party.com";
  return u.origin;
})();
const production = process.env.NODE_ENV === "production";
const uuid = z.string().uuid();
const email = z
  .email()
  .max(254)
  .transform((s) => s.toLowerCase());
const fail = (status: number, message: string) => {
  throw Object.assign(new Error(message), { statusCode: status });
};
const id = (r: FastifyRequest, key = "id") =>
  uuid.parse((r.params as any)[key]);
const body = (r: FastifyRequest) => r.body as any;
const page = (r: FastifyRequest) => {
  const p = z
    .object({
      offset: z.coerce.number().int().min(0).max(100000).default(0),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    })
    .parse(r.query);
  return [p.limit, p.offset];
};
/** Everything Discover needs before a profile may be shown: same rule for publishing and for the photo check. */
export async function readyToPublish(q: typeof query, userId: string) {
  return Boolean(
    (
      await q(
        `SELECT 1 FROM profiles p JOIN users u ON u.id=p.user_id WHERE p.user_id=$1 AND u.email_verified AND p.name<>'' AND p.bio<>''
         AND p.location_consent AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL AND cardinality(p.interests)>0
         AND EXISTS(SELECT 1 FROM profile_photos WHERE user_id=$1 AND moderation_status='approved')`,
        [userId],
      )
    ).rowCount,
  );
}
/** True when the only thing missing is the staff check of a photo that is already uploaded. */
export async function onlyPhotoWaiting(q: typeof query, userId: string) {
  return Boolean(
    (
      await q(
        `SELECT 1 FROM profiles p JOIN users u ON u.id=p.user_id WHERE p.user_id=$1 AND u.email_verified AND p.name<>'' AND p.bio<>''
         AND p.location_consent AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL AND cardinality(p.interests)>0
         AND EXISTS(SELECT 1 FROM profile_photos WHERE user_id=$1 AND moderation_status='pending')
         AND NOT EXISTS(SELECT 1 FROM profile_photos WHERE user_id=$1 AND moderation_status='approved')`,
        [userId],
      )
    ).rowCount,
  );
}
export async function notify(
  q: typeof query,
  user: string,
  kind: string,
  text: string,
  bell: BellContext = {},
) {
  const r = await q(
    `INSERT INTO notifications(user_id,kind,body) SELECT $1,$2,$3 FROM profiles WHERE user_id=$1 AND COALESCE((notification_preferences->>$2)::boolean,true)`,
    [user, kind, text],
  );
  // Same preference gate: only notifications the person gets in dating are copied to the main bell.
  if (r.rowCount) void mirrorToBell(user, kind, kind === "account" ? { ...bell, text } : bell);
}
async function audit(
  q: typeof query,
  actor: string,
  action: string,
  target: string | null = null,
) {
  await q(
    "INSERT INTO audit_events(actor_id,action,target_id) VALUES($1,$2,$3)",
    [actor, action, target],
  );
}
export async function getUser(r: FastifyRequest) {
  if(unifiedEnabled())return unifiedUser(r);
  const sid = r.cookies.sid;
  if (!sid) fail(401, "Please sign in");
  const u = (
    await query(
      `SELECT u.* FROM user_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.status='active'`,
      [hash(sid!)],
    )
  ).rows[0];
  if (!u) fail(401, "Session expired");
  return u;
}
async function member(q: typeof query, cid: string, user: string) {
  const m = (
    await q(
      `SELECT m.* FROM conversations c JOIN matches m ON m.id=c.match_id WHERE c.id=$1 AND $2 IN (m.user_a,m.user_b) AND m.status='active' AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.actor_id=m.user_a AND b.target_id=m.user_b) OR (b.actor_id=m.user_b AND b.target_id=m.user_a)) AND NOT EXISTS(SELECT 1 FROM users u WHERE u.id IN (m.user_a,m.user_b) AND u.status<>'active')`,
      [cid, user],
    )
  ).rows[0];
  if (!m) fail(404, "Conversation unavailable");
  if((await sharedEligibleIds([m.user_a,m.user_b])).length!==2)fail(404,"Conversation unavailable");
  return m;
}
async function pairlock(q: typeof query, a: string, b: string) {
  await q("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
    [a, b].sort().join(":"),
  ]);
}
async function plan(user: string) {
  return (
    (
      await query(
        `SELECT plan FROM subscriptions WHERE user_id=$1 AND status IN ('active','trialing') AND expires_at>now() ORDER BY CASE plan WHEN 'premium' THEN 0 ELSE 1 END LIMIT 1`,
        [user],
      )
    ).rows[0]?.plan || "free"
  );
}
/** Paid limits are off during launch, as the pricing page says; PLAN_LIMITS_ENFORCED=true turns them on. */
const planLimitsOn = () => sandboxAllowed() && process.env.PLAN_LIMITS_ENFORCED === "true";
async function canInterest(user: string) {
  return !planLimitsOn() || (await plan(user)) !== "free";
}
/** How long after an unmatch or block a member can still find and report the person from Matches. */
export const REPORT_AFTER_END_DAYS = 30;
export async function profiles(
  q: typeof query,
  ids: string[],
  viewer?: string,
) {
  ids=await sharedEligibleIds(ids);
  if (!ids.length) return [];
  const rows = (
    await q(
      `SELECT p.user_id AS id,p.name,p.bio,p.gender,p.gender_identity,p.pronouns,p.intention,p.prompts,p.orientation,p.orientation_visible,p.city,p.interests,p.attributes,p.verified,p.hide_distance,p.latitude,p.longitude,p.location_consent,extract(year FROM age(u.dob))::int AS age,COALESCE((SELECT json_agg(json_build_object('id',f.id,'url','/api/v1/media/'||f.id) ORDER BY f.position,f.created_at) FROM profile_photos f WHERE f.user_id=u.id AND f.moderation_status='approved'),'[]') AS photos FROM profiles p JOIN users u ON u.id=p.user_id WHERE u.id=ANY($1::uuid[]) AND u.status='active'
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.actor_id=$2::uuid AND b.target_id=u.id) OR (b.target_id=$2::uuid AND b.actor_id=u.id))`,
      [ids, viewer ?? null],
    )
  ).rows;
  const mine = viewer
    ? (await q("SELECT * FROM profiles WHERE user_id=$1", [viewer])).rows[0]
    : null;
  // Return profiles in the order of `ids` (the caller's ranking), not DB order.
  const position = new Map(ids.map((x, i) => [x, i]));
  rows.sort((a, b) => (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0));
  return rows.map((p) => {
    const km =
      mine?.location_consent &&
      p.location_consent &&
      mine.latitude !== null &&
      p.latitude !== null
        ? distance(mine.latitude, mine.longitude, p.latitude, p.longitude)
        : null;
    delete p.latitude;
    delete p.longitude;
    delete p.location_consent;
    // Orientation is private unless the member chose to show it.
    if (!p.orientation_visible) delete p.orientation;
    delete p.orientation_visible;
    if (!p.pronouns) delete p.pronouns;
    // City-level only: distances are bucketed, never exact.
    return { ...p, distance: p.hide_distance ? null : coarseDistance(km) };
  });
}
export async function eligible(q: typeof query, user: string, target?: string) {
  return (await eligibleCandidates(q, user, target)).map((c) => c.id);
}
/**
 * Eligible candidates with their intention, in the same order `eligible`
 * returns ids. With `excludeSeen` the caller's likes/passes are excluded in SQL
 * (CODE-008) instead of loading them into memory and filtering with includes.
 */
async function eligibleCandidates(
  q: typeof query,
  user: string,
  target?: string,
  excludeSeen = false,
): Promise<{ id: string; intention: any }[]> {
  const mine = (
    await q(
      `SELECT p.*,u.dob,u.email_verified,u.status,d.min_age,d.max_age,d.distance_km,d.genders FROM profiles p JOIN users u ON u.id=p.user_id JOIN discovery_preferences d ON d.user_id=p.user_id WHERE p.user_id=$1`,
      [user],
    )
  ).rows[0];
  if (
    !mine?.complete ||
    !mine.email_verified ||
    !mine.visible ||
    mine.status !== "active"
  )
    return [];
  // Same outcome as the per-candidate check below, without querying candidates.
  if (!mine.location_consent || mine.latitude === null) return [];
  const candidates = (
    await q(
      `/* Stable tie-break (owner decision 2026-12-06): last active desc, then id. Last active = latest of profile update and newest session. */ SELECT p.*,u.dob,d.min_age,d.max_age,d.distance_km,d.genders FROM profiles p JOIN users u ON u.id=p.user_id JOIN discovery_preferences d ON d.user_id=p.user_id WHERE u.id<>$1 AND ($2::uuid IS NULL OR u.id=$2) AND u.status='active' AND u.email_verified AND p.complete AND p.visible AND NOT EXISTS(SELECT 1 FROM blocks WHERE (actor_id=$1 AND target_id=u.id) OR (actor_id=u.id AND target_id=$1)) AND NOT EXISTS(SELECT 1 FROM matches WHERE (user_a=least($1::uuid,u.id) AND user_b=greatest($1::uuid,u.id))) AND p.location_consent AND p.latitude IS NOT NULL AND (NOT $3::boolean OR (NOT EXISTS(SELECT 1 FROM likes sl WHERE sl.actor_id=$1 AND sl.target_id=u.id) AND NOT EXISTS(SELECT 1 FROM passes sp WHERE sp.actor_id=$1 AND sp.target_id=u.id))) ORDER BY GREATEST(p.updated_at,(SELECT max(s.created_at) FROM user_sessions s WHERE s.user_id=u.id)) DESC NULLS LAST,u.id`,
      [user, target || null, excludeSeen],
    )
  ).rows;
  const kept = candidates.filter(
      (p) =>
        age(p.dob) >= mine.min_age &&
        age(p.dob) <= mine.max_age &&
        age(mine.dob) >= p.min_age &&
        age(mine.dob) <= p.max_age &&
        mine.genders.includes(p.gender) &&
        p.genders.includes(mine.gender) &&
        mine.location_consent &&
        p.location_consent &&
        mine.latitude !== null &&
        p.latitude !== null &&
        distance(mine.latitude, mine.longitude, p.latitude, p.longitude) <=
          Math.min(mine.distance_km, p.distance_km),
  );
  const allowed = new Set(
    await sharedEligibleIds(kept.map((p) => p.user_id as string)),
  );
  return kept
    .filter((p) => allowed.has(p.user_id))
    .map((p) => ({ id: p.user_id as string, intention: p.intention || null }));
}
const PROMPT_TEXT = PROMPTS;
/**
 * Comments left on a prompt or photo become opening messages when the match is
 * created, in like order, as long as the message-first rule allows the sender.
 */
async function insertOpeners(
  q: typeof query,
  cid: string,
  firstLiker: string,
  secondLiker: string,
) {
  const likes = (
    await q(
      "SELECT l.actor_id,l.target_kind,l.target_ref,l.comment,p.prompts FROM likes l JOIN profiles p ON p.user_id=l.target_id WHERE ((l.actor_id=$1 AND l.target_id=$2) OR (l.actor_id=$2 AND l.target_id=$1)) AND l.comment IS NOT NULL ORDER BY l.created_at",
      [firstLiker, secondLiker],
    )
  ).rows;
  for (const l of likes) {
    if (!(await messageAllowed(q, cid, l.actor_id))) continue;
    const prompt =
      l.target_kind === "prompt"
        ? (l.prompts || []).find((x: any) => x.id === l.target_ref)
        : null;
    const context = prompt
      ? `Re: "${PROMPT_TEXT[prompt.id] || "prompt"}" (${String(prompt.answer).slice(0, 80)})`
      : "Re: your photo";
    await q(
      "INSERT INTO messages(conversation_id,sender_id,body,client_id) VALUES($1,$2,$3,$4)",
      [cid, l.actor_id, `${context}\n${l.comment}`.slice(0, 2000), randomUUID()],
    );
  }
}
async function conversationState(q: typeof query, cid: string) {
  const row = (
    await q(
      `SELECT m.*,(SELECT count(*)::int FROM messages WHERE conversation_id=$1) AS message_count,pa.message_first AS a_first,pb.message_first AS b_first FROM conversations c JOIN matches m ON m.id=c.match_id JOIN profiles pa ON pa.user_id=m.user_a JOIN profiles pb ON pb.user_id=m.user_b WHERE c.id=$1`,
      [cid],
    )
  ).rows[0];
  return row;
}
async function messageAllowed(q: typeof query, cid: string, sender: string) {
  const m = await conversationState(q, cid);
  if (!m || matchState(m, m.message_count) === "expired") return false;
  const senderIsA = m.user_a === sender;
  return canSendMessage({
    sender,
    firstLiker: m.first_liker,
    senderMessageFirst: senderIsA ? m.a_first : m.b_first,
    peerMessageFirst: senderIsA ? m.b_first : m.a_first,
    messageCount: m.message_count,
  });
}
function describeMatch(m: any, viewer: string) {
  const state = matchState(m, m.message_count);
  const viewerIsA = m.user_a === viewer;
  const mine = viewerIsA ? m.a_first : m.b_first,
    theirs = viewerIsA ? m.b_first : m.a_first;
  return {
    state,
    expires_at: state === "pending" ? m.expires_at : null,
    can_extend: canExtend(m, m.message_count),
    can_message:
      state !== "expired" &&
      canSendMessage({
        sender: viewer,
        firstLiker: m.first_liker,
        senderMessageFirst: mine,
        peerMessageFirst: theirs,
        messageCount: m.message_count,
      }),
    message_first_rule: Boolean(mine && theirs) && m.message_count === 0,
  };
}
/**
 * Who a request counts against in the rate limiter. This service only listens on loopback behind the web app's
 * proxy, so the socket address is the same for everybody: limiting by it would share one allowance between all
 * members. In production Cloudflare sets cf-connecting-ip itself, so a client
 * cannot forge it; X-Forwarded-For is only the fallback for setups without Cloudflare.
 */
export function rateLimitKey(r: Pick<FastifyRequest, "headers" | "ip">) {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(",") : v) ?? "";
  const ip = one(r.headers["cf-connecting-ip"]).trim() || one(r.headers["x-forwarded-for"]).split(",").at(-1)!.trim() || r.ip;
  return ip.slice(0, 64);
}
export async function buildApp(
  options: { billingProvider?: () => BillingProvider } = {},
) {
  const app = Fastify({
    logger: production
      ? {
          redact: [
            "req.headers.cookie",
            "req.headers.authorization",
            "body.password",
            "body.token",
          ],
        }
      : false,
    bodyLimit: 1048576,
  });
  await app.register(cookie);
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'", origin, origin.replace("http", "ws")],
      },
    },
  });
  // Generous on purpose: several people can share one address (an office, a café), and each screen makes a few calls.
  const devLimit = Number(process.env.PAIRLY_TEST_RATE_LIMIT_MAX || 200);
  await app.register(rateLimit, { max: production ? 400 : Math.max(20, Math.min(2000, Number.isFinite(devLimit) ? devLimit : 200)), timeWindow: "1 minute", keyGenerator: rateLimitKey });
  await app.register(multipart, {
    limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  });
  await app.register(websocket, { options: { maxPayload: 8192 } });
  // Live events reach a user's sockets in every app process (F095); each socket's session is re-checked on delivery.
  const live = createRealtime({ redisUrl: process.env.REDIS_URL, authorize: getUser, log: (m) => app.log.warn(m) });
  app.addHook("onClose", async () => live.stop());
  const emit = live.emit;
  const disconnect = (user: string) => live.close(user, 1008, "Session ended");
  app.addHook("onRequest", async (r) => {
    if (
      !["GET", "HEAD", "OPTIONS"].includes(r.method) &&
      !r.url.startsWith("/api/v1/webhooks/")
    ) {
      const o = r.headers.origin;
      const fromConsole = o === staffOrigin && unifiedEnabled() && r.url.startsWith("/api/v1/admin/");
      if ((o && o !== origin && !fromConsole) || (production && !o))
        fail(403, "Request origin rejected");
    }
  });
  app.setErrorHandler((e: any, r, reply) => {
    if (e instanceof z.ZodError)
      return reply
        .code(400)
        .send({
          error: "Please check your input",
          details: e.issues.map((i) => ({
            field: i.path.join("."),
            message: i.message,
          })),
        });
    const code = e.code === "23505" ? 409 : e.statusCode || 500;
    if (code >= 500) {
      app.log.error({ code: e.code }, "Request failed");
      captureRequestError(e, r);
    }
    return reply
      .code(code)
      .send({
        error:
          code >= 500
            ? "Service unavailable. Please retry."
            : e.code === "23505"
              ? "This record already exists"
              : e.message,
      });
  });
  const route = (method: any, url: string, handler: any, auth = true) =>
    app.route({
      method,
      url: "/api/v1" + url,
      config: url.startsWith("/auth/")
        ? { rateLimit: { max: 20, timeWindow: "1 minute" } }
        : method === "POST" && url === "/users/:id/report"
          ? { rateLimit: { max: 20, timeWindow: "1 hour" } }
          : method === "POST" && url === "/conversations/:id/messages"
            ? { rateLimit: { max: 60, timeWindow: "1 minute" } }
            : undefined,
      handler: async (r, reply) => {
        if(unifiedEnabled()&&url.startsWith('/auth/'))fail(409,'Use the shared Meet-Date-Party account settings');
        const u = !auth
          ? null
          : unifiedEnabled() && url.startsWith("/admin/")
            ? await staffUser(r, method === "GET" ? "SUPPORT" : "MODERATOR")
            : unifiedEnabled() && url === "/media/:id"
              ? await memberOrStaff(r)
              : await getUser(r);
        return handler(r, reply, u);
      },
    });
  route('GET','/unified/me',async(r:FastifyRequest)=>{if(!unifiedEnabled())fail(404,'Unified identity is not enabled');return unifiedBootstrap(r);},false);
  route('POST','/unified/restore',async(r:FastifyRequest)=>{if(!unifiedEnabled())fail(404,'Unified identity is not enabled');return unifiedRestore(r,restoreDatingAccount);},false);
  route('POST','/unified/enroll',async(r:FastifyRequest)=>{if(!unifiedEnabled())fail(404,'Unified identity is not enabled');const d=z.object({dob:z.iso.date()}).parse(body(r));return enrollUnified(r,d.dob);},false);
  route(
    "GET",
    "/health",
    async () => {
      await query("SELECT 1");
      return { status: "ok" };
    },
    false,
  );
  route(
    "POST",
    "/auth/logout",
    async (r: FastifyRequest, reply: any, u: any) => {
      await query("DELETE FROM user_sessions WHERE token_hash=$1", [
        hash(r.cookies.sid || ""),
      ]);
      disconnect(u.id);
      reply.clearCookie("sid", { path: "/" });
      return { ok: true };
    },
  );
  route(
    "POST",
    "/auth/refresh",
    async (r: FastifyRequest, reply: any, u: any) => {
      const t = token();
      await transaction(async (q) => {
        await q("DELETE FROM user_sessions WHERE token_hash=$1", [
          hash(r.cookies.sid || ""),
        ]);
        await q(
          "INSERT INTO user_sessions VALUES($1,$2,now()+interval '7 days',now())",
          [hash(t), u.id],
        );
      });
      reply.setCookie("sid", t, {
        path: "/",
        httpOnly: true,
        secure: production,
        sameSite: "strict",
        maxAge: 604800,
      });
      return { ok: true };
    },
  );
  route("GET", "/profile/me", async (_r: any, _p: any, u: any) => {
    const p = (await query("SELECT * FROM profiles WHERE user_id=$1", [u.id]))
      .rows[0];
    const pref = (
      await query("SELECT * FROM discovery_preferences WHERE user_id=$1", [
        u.id,
      ])
    ).rows[0];
    return {
      ...p,
      id: u.id,
      email: u.email,
      email_verified: u.email_verified,
      age: age(u.dob),
      role: u.role,
      photos: (
        await query(
          "SELECT id,'/api/v1/media/'||id AS url,moderation_status FROM profile_photos WHERE user_id=$1 ORDER BY position,created_at",
          [u.id],
        )
      ).rows,
      preferences: pref,
      plan: await plan(u.id),
      can_interest: await canInterest(u.id),
    };
  });
  const profileSchema = z
    .object({
      name: z.string().trim().min(1).max(60).optional(),
      bio: z.string().trim().max(500).optional(),
      gender: z.enum(["woman", "man", "nonbinary"]).optional(),
      gender_identity: z.string().trim().max(40).nullable().optional(),
      pronouns: z.string().trim().max(30).nullable().optional(),
      orientation: z.string().trim().max(40).nullable().optional(),
      orientation_visible: z.boolean().optional(),
      intention: intentionSchema.nullable().optional(),
      prompts: promptsSchema.optional(),
      message_first: z.boolean().optional(),
      city: z.string().trim().max(80).optional(),
      latitude: z.number().min(-90).max(90).nullable().optional(),
      longitude: z.number().min(-180).max(180).nullable().optional(),
      location_consent: z.boolean().optional(),
      interests: z.array(z.string().trim().min(1).max(35)).max(12).optional(),
      attributes: z.record(z.string().max(40), z.string().max(150)).optional(),
      visible: z.boolean().optional(),
      hide_distance: z.boolean().optional(),
      onboarding_step: z.number().int().min(0).max(13).optional(),
      complete: z.boolean().optional(),
      notification_preferences: z
        .object({
          like: z.boolean(),
          match: z.boolean(),
          message: z.boolean(),
          account: z.boolean(),
        })
        .optional(),
    })
    .strict();
  route("PATCH", "/profile/me", async (r: FastifyRequest, _p: any, u: any) => {
    const d = profileSchema.parse(body(r));
    let waiting: "photo" | null = null,
      published = false;
    // Store only an approximate position (about 11 km), never the device's exact coordinates.
    for (const k of ["latitude", "longitude"] as const)
      if (typeof d[k] === "number") d[k] = Math.round(d[k] * 10) / 10;
    await transaction(async (q) => {
      await q("SELECT 1 FROM profiles WHERE user_id=$1 FOR UPDATE", [u.id]);
      for (const [k, v] of Object.entries(d))
        await q(
          `UPDATE profiles SET ${k}=$1,updated_at=now() WHERE user_id=$2`,
          [
            k === "attributes" ||
            k === "notification_preferences" ||
            k === "prompts"
              ? JSON.stringify(v)
              : v === "" &&
                  ["gender_identity", "pronouns", "orientation"].includes(k)
                ? null
                : v,
            u.id,
          ],
        );
      await q(
        "UPDATE profiles SET latitude=NULL,longitude=NULL WHERE user_id=$1 AND NOT location_consent",
        [u.id],
      );
      const ready = await readyToPublish(q, u.id);
      if (d.complete && !ready) {
        // Everything but the photo check is done: remember the wish to publish (step 13). Approving the photo
        // then publishes the profile (see /admin/photos/:id), so the member does not have to come back.
        if (await onlyPhotoWaiting(q, u.id)) {
          await q("UPDATE profiles SET onboarding_step=13,complete=false WHERE user_id=$1", [u.id]);
          waiting = "photo";
          return;
        }
        fail(
          400,
          "Verify your email and add your name, bio, location, interests and photo first",
        );
      }
      if (!ready)
        await q("UPDATE profiles SET complete=false WHERE user_id=$1", [u.id]);
      published = Boolean(ready && (d.complete || (await q("SELECT complete FROM profiles WHERE user_id=$1", [u.id])).rows[0]?.complete));
    });
    return { ok: true, complete: published, waiting };
  });
  route(
    "PATCH",
    "/profile/preferences",
    async (r: FastifyRequest, _p: any, u: any) => {
      const d = z
        .object({
          min_age: z.number().int().min(18).max(100),
          max_age: z.number().int().min(18).max(100),
          distance_km: z.number().int().min(1).max(500),
          genders: z
            .array(z.enum(["woman", "man", "nonbinary"]))
            .min(1)
            .max(3),
          intentions: z.array(intentionSchema).max(6).optional(),
          only_matching_intentions: z.boolean().optional(),
        })
        .refine((d) => d.min_age <= d.max_age)
        .parse(body(r));
      await query(
        "UPDATE discovery_preferences SET min_age=$1,max_age=$2,distance_km=$3,genders=$4,intentions=COALESCE($6,intentions),only_matching_intentions=COALESCE($7,only_matching_intentions) WHERE user_id=$5",
        [
          d.min_age,
          d.max_age,
          d.distance_km,
          d.genders,
          u.id,
          d.intentions ? [...new Set(d.intentions)] : null,
          d.only_matching_intentions ?? null,
        ],
      );
      return { ok: true };
    },
  );
  route(
    "POST",
    "/profile/photos",
    async (r: FastifyRequest, reply: any, u: any) => {
      if (
        (
          await query(
            "SELECT count(*)::int AS n FROM profile_photos WHERE user_id=$1",
            [u.id],
          )
        ).rows[0].n >= 9
      )
        fail(400, "You can upload up to nine photos");
      const f = await r.file();
      if (!f || !["image/jpeg", "image/png", "image/webp"].includes(f.mimetype))
        fail(400, "Choose a JPEG, PNG or WebP photo");
      let buf: Buffer;
      try {
        buf = await sharp(await f!.toBuffer(), { limitInputPixels: 25000000 })
          .rotate()
          .resize(1200, 1600, { fit: "inside", withoutEnlargement: true })
          .webp({ quality: 85 })
          .toBuffer();
      } catch {
        fail(400, "The image could not be processed");
      }
      const decision = await photoModerator.review(buf!);
      if (decision === "rejected")
        fail(
          400,
          "This photo could not be approved. Please choose another image",
        );
      await mkdir(".data/media", { recursive: true });
      const key = randomUUID() + ".webp";
      await writeFile(".data/media/" + key, buf!);
      let p: any;
      try {
        p = await transaction(async (q) => {
          await q("SELECT 1 FROM profiles WHERE user_id=$1 FOR UPDATE", [u.id]);
          const n = (
            await q(
              "SELECT count(*)::int n FROM profile_photos WHERE user_id=$1",
              [u.id],
            )
          ).rows[0].n;
          if (n >= 9) fail(400, "You can upload up to nine photos");
          return (
            await q(
              "INSERT INTO profile_photos(user_id,storage_key,position,moderation_status) VALUES($1,$2,$3,$4) RETURNING id",
              [u.id, key, n, decision],
            )
          ).rows[0];
        });
      } catch (e) {
        await unlink(".data/media/" + key).catch(() => {});
        throw e;
      }
      reply.code(201);
      return {
        id: p.id,
        url: "/api/v1/media/" + p.id,
        moderation_status: decision,
      };
    },
  );
  route(
    "DELETE",
    "/profile/photos/:id",
    async (r: FastifyRequest, _p: any, u: any) => {
      const p = (
        await query(
          "DELETE FROM profile_photos WHERE id=$1 AND user_id=$2 RETURNING storage_key",
          [id(r), u.id],
        )
      ).rows[0];
      if (!p) fail(404, "Photo not found");
      await unlink(".data/media/" + p.storage_key).catch(() => {});
      await query(
        "UPDATE profiles SET complete=false WHERE user_id=$1 AND NOT EXISTS(SELECT 1 FROM profile_photos WHERE user_id=$1)",
        [u.id],
      );
      return { ok: true };
    },
  );
  route(
    "PATCH",
    "/profile/photos/order",
    async (r: FastifyRequest, _p: any, u: any) => {
      const d = z.object({ ids: z.array(uuid).max(9) }).parse(body(r));
      await transaction(async (q) => {
        const all = (
          await q("SELECT id FROM profile_photos WHERE user_id=$1 FOR UPDATE", [
            u.id,
          ])
        ).rows.map((p) => p.id);
        if (
          d.ids.length !== all.length ||
          new Set(d.ids).size !== all.length ||
          d.ids.some((x) => !all.includes(x))
        )
          fail(400, "Provide each of your photo IDs once");
        for (const [i, p] of d.ids.entries())
          await q("UPDATE profile_photos SET position=$1 WHERE id=$2", [i, p]);
      });
      return { ok: true };
    },
  );
  route("GET", "/media/:id", async (r: FastifyRequest, reply: any, u: any) => {
    const p = (
      await query(
        "SELECT f.* FROM profile_photos f JOIN users u ON u.id=f.user_id WHERE f.id=$1 AND u.status='active' AND (f.moderation_status='approved' OR $2::boolean OR f.user_id=$3)",
        [id(r), u.role === "admin", u.id],
      )
    ).rows[0];
    if (!p) fail(404, "Photo unavailable");
    if (u.role !== "admin" && p.user_id !== u.id && !(await sharedEligibleIds([p.user_id])).length)
      fail(404, "Photo unavailable");
    const allowed =
      u.role === "admin" ||
      p.user_id === u.id ||
      (await eligible(query, u.id, p.user_id)).length ||
      (
        await query(
          `SELECT 1 FROM matches WHERE user_a=least($1::uuid,$2::uuid) AND user_b=greatest($1::uuid,$2::uuid) AND status='active'
            AND NOT EXISTS (SELECT 1 FROM blocks WHERE (actor_id=$1 AND target_id=$2) OR (actor_id=$2 AND target_id=$1))`,
          [u.id, p.user_id],
        )
      ).rowCount;
    if (!allowed) fail(404, "Photo unavailable");
    // A row whose file is gone (restored database, cleaned disk) is simply unavailable, not a server error.
    const file = await readFile(".data/media/" + p.storage_key).catch((e) => {
      if (e?.code === "ENOENT") fail(404, "Photo unavailable");
      throw e;
    });
    reply.header("Cache-Control", "private, no-store");
    return reply.type("image/webp").send(file);
  });
  route("GET", "/discovery", async (r: FastifyRequest, _p: any, u: any) => {
    const [limit, offset] = page(r);
    // CODE-008: likes/passes are excluded in SQL and intentions come from the
    // same candidate query. Ranking (rankByIntent) is unchanged.
    const [unseen, pref] = await Promise.all([
      eligibleCandidates(query, u.id, undefined, true),
      query(
        "SELECT p.intention,d.intentions,d.only_matching_intentions FROM profiles p JOIN discovery_preferences d ON d.user_id=p.user_id WHERE p.user_id=$1",
        [u.id],
      ).then((x) => x.rows[0]),
    ]);
    const ranked = rankByIntent(pref?.intention || null, unseen, {
      onlyMatching: pref?.only_matching_intentions,
      wanted: pref?.intentions,
    }).map((x) => x.id);
    return {
      items: await profiles(query, ranked.slice(offset, offset + limit), u.id),
    };
  });
  route("GET", "/options", async () => ({
    intentions: INTENTIONS,
    prompts: Object.entries(PROMPTS).map(([id, text]) => ({ id, text })),
    genderIdentities: GENDER_IDENTITIES,
    orientations: ORIENTATIONS,
    reportCategories: REPORT_CATEGORIES,
  }));
  route("GET", "/discovery/:id", async (r: FastifyRequest, _p: any, u: any) => {
    const ids = await eligible(query, u.id, id(r));
    if (!ids.length) fail(404, "Profile unavailable");
    return (await profiles(query, ids, u.id))[0];
  });
  // Rewind: undo the caller's most recent pass (within 24h) so the profile reappears.
  route("POST", "/discovery/rewind", async (_r: FastifyRequest, _p: any, u: any) => {
    const row = (
      await query(
        "DELETE FROM passes WHERE (actor_id,target_id)=(SELECT actor_id,target_id FROM passes WHERE actor_id=$1 AND created_at>now()-interval '24 hours' ORDER BY created_at DESC LIMIT 1) RETURNING target_id",
        [u.id],
      )
    ).rows[0];
    if (!row) fail(404, "Nothing to rewind");
    const eligibleNow = (await eligible(query, u.id, row.target_id)).length > 0;
    return {
      rewound: row.target_id,
      profile: eligibleNow
        ? (await profiles(query, [row.target_id], u.id))[0]
        : null,
    };
  });
  for (const action of ["like", "pass", "interest"])
    route(
      "POST",
      "/discovery/:id/" + action,
      async (r: FastifyRequest, _p: any, u: any) => {
        const target = id(r);
        const extra = z
          .object({
            target: z
              .object({
                kind: z.enum(["prompt", "photo"]),
                ref: z.string().max(60),
              })
              .strict()
              .optional(),
            comment: z.string().trim().min(1).max(300).optional(),
          })
          .strict()
          .parse(body(r) || {});
        if (action === "pass" && (extra.target || extra.comment))
          fail(400, "Passes cannot carry a comment");
        if (extra.comment && !extra.target)
          fail(400, "Choose a prompt or photo to comment on");
        if (action === "interest" && !(await canInterest(u.id)))
          fail(403, "Enhanced interest needs a paid plan");
        const result = await transaction(async (q) => {
          await pairlock(q, u.id, target);
          if (!(await eligible(q, u.id, target)).length)
            fail(400, "Profile is no longer eligible");
          if (
            (
              await q(
                "SELECT 1 FROM likes WHERE actor_id=$1 AND target_id=$2 UNION SELECT 1 FROM passes WHERE actor_id=$1 AND target_id=$2",
                [u.id, target],
              )
            ).rowCount
          )
            fail(409, "You have already responded to this profile");
          if (extra.target) {
            const t = extra.target;
            const ok =
              t.kind === "prompt"
                ? (
                    await q(
                      "SELECT 1 FROM profiles WHERE user_id=$1 AND prompts @> $2::jsonb",
                      [target, JSON.stringify([{ id: t.ref }])],
                    )
                  ).rowCount
                : uuid.safeParse(t.ref).success &&
                  (
                    await q(
                      "SELECT 1 FROM profile_photos WHERE id=$1 AND user_id=$2 AND moderation_status='approved'",
                      [t.ref, target],
                    )
                  ).rowCount;
            if (!ok) fail(400, "That prompt or photo is not on this profile");
          }
          if (action === "pass") {
            await q("INSERT INTO passes(actor_id,target_id) VALUES($1,$2)", [
              u.id,
              target,
            ]);
            return { matched: false };
          }
          await q(
            "INSERT INTO likes(actor_id,target_id,kind,target_kind,target_ref,comment) VALUES($1,$2,$3,$4,$5,$6)",
            [
              u.id,
              target,
              action,
              extra.target?.kind ?? null,
              extra.target?.ref ?? null,
              extra.comment ?? null,
            ],
          );
          await notify(
            q,
            target,
            "like",
            extra.comment
              ? "Someone commented on your profile"
              : "Someone liked your profile",
          );
          if (
            (
              await q(
                "SELECT 1 FROM likes WHERE actor_id=$1 AND target_id=$2",
                [target, u.id],
              )
            ).rowCount
          ) {
            const m = (
              await q(
                "INSERT INTO matches(user_a,user_b,first_liker) VALUES(least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid),$2) RETURNING id",
                [u.id, target],
              )
            ).rows[0];
            const c = (
              await q(
                "INSERT INTO conversations(match_id) VALUES($1) RETURNING id",
                [m.id],
              )
            ).rows[0];
            await insertOpeners(q, c.id, target, u.id);
            for (const who of [u.id, target])
              await notify(
                q,
                who,
                "match",
                "A new connection! You have a mutual match.",
                { peer: who === u.id ? target : u.id },
              );
            return { matched: true, matchId: m.id, conversationId: c.id };
          }
          return { matched: false };
        });
        emit(target, { type: "refresh" });
        emit(u.id, { type: "refresh" });
        return result;
      },
    );
  for (const direction of ["received", "sent"])
    route(
      "GET",
      "/likes/" + direction,
      async (r: FastifyRequest, _p: any, u: any) => {
        const [limit, offset] = page(r);
        if (direction === "received" && planLimitsOn() && (await plan(u.id)) !== "premium") {
          return {
            gated: true,
            count: (
              await query(
                `SELECT count(*)::int n FROM likes l JOIN users u ON u.id=l.actor_id WHERE l.target_id=$1 AND u.status='active' AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.actor_id=$1 AND b.target_id=l.actor_id) OR (b.target_id=$1 AND b.actor_id=l.actor_id))`,
                [u.id],
              )
            ).rows[0].n,
            items: [],
          };
        }
        const rows = (
          await query(
            `SELECT ${direction === "received" ? "actor_id" : "target_id"} AS id,kind,created_at FROM likes WHERE ${direction === "received" ? "target_id" : "actor_id"}=$1 AND NOT EXISTS(SELECT 1 FROM blocks WHERE (actor_id=$1 AND target_id=${direction === "received" ? "likes.actor_id" : "likes.target_id"}) OR (target_id=$1 AND actor_id=${direction === "received" ? "likes.actor_id" : "likes.target_id"})) ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
            [u.id, limit, offset],
          )
        ).rows;
        const ps = await profiles(
          query,
          rows.map((x) => x.id),
          u.id,
        );
        return {
          items: ps.map((p) => ({ ...p, ...rows.find((x) => x.id === p.id) })),
        };
      },
    );
  async function listMatches(r: FastifyRequest, u: { id: string }) {
    const [limit, offset] = page(r);
    const rows = (
      await query(
        `SELECT m.*,c.id conversation_id,(SELECT count(*)::int FROM messages mc WHERE mc.conversation_id=c.id) message_count,(SELECT message_first FROM profiles WHERE user_id=m.user_a) a_first,(SELECT message_first FROM profiles WHERE user_id=m.user_b) b_first,CASE WHEN m.user_a=$1 THEN m.user_b ELSE m.user_a END peer_id,(SELECT count(*)::int FROM messages msg WHERE msg.conversation_id=c.id AND msg.sender_id<>$1 AND NOT EXISTS(SELECT 1 FROM message_receipts mr WHERE mr.message_id=msg.id AND mr.user_id=$1 AND mr.read_at IS NOT NULL)) unread FROM matches m JOIN conversations c ON c.match_id=m.id WHERE $1 IN(m.user_a,m.user_b) AND m.status='active' ORDER BY m.created_at DESC, m.id DESC LIMIT $2 OFFSET $3`,
        [u.id, limit, offset],
      )
    ).rows;
    const ps = await profiles(
      query,
      rows.map((x) => x.peer_id),
      u.id,
    );
    return {
      items: rows
        .filter((x) => ps.some((p) => p.id === x.peer_id))
        .map((x) => {
          const { a_first: _a, b_first: _b, ...rest } = x;
          return {
            ...rest,
            ...describeMatch(x, u.id),
            profile: ps.find((p) => p.id === x.peer_id),
          };
        }),
    };
  }
  route("GET", "/matches", (r: FastifyRequest, _p: unknown, u: { id: string }) => listMatches(r, u));
  // Matches that ended by unmatch or block in the last REPORT_AFTER_END_DAYS days, so a member can still report the
  // person. Only the name is shown: photos and the chat stay closed.
  route("GET", "/matches/ended", async (_r: FastifyRequest, _p: unknown, u: { id: string }) => ({
    report_days: REPORT_AFTER_END_DAYS,
    items: (
      await query(
        `SELECT m.id,m.status AS ended,m.ended_at,x.peer_id,p.name,m.ended_at + make_interval(days => $2) AS report_until,
          EXISTS(SELECT 1 FROM reports r WHERE r.reporter_id=$1 AND r.target_id=x.peer_id AND r.created_at>=m.created_at) AS reported
        FROM matches m CROSS JOIN LATERAL (SELECT CASE WHEN m.user_a=$1 THEN m.user_b ELSE m.user_a END AS peer_id) x
        JOIN profiles p ON p.user_id=x.peer_id
        WHERE $1 IN(m.user_a,m.user_b) AND m.status IN('unmatched','blocked') AND m.ended_at > now() - make_interval(days => $2)
        ORDER BY m.ended_at DESC LIMIT 50`,
        [u.id, REPORT_AFTER_END_DAYS],
      )
    ).rows,
  }));
  route("GET", "/matches/:id", async (r: FastifyRequest, _p: any, u: any) => {
    const m = (
      await query(
        "SELECT m.*,c.id conversation_id,(SELECT count(*)::int FROM messages mc WHERE mc.conversation_id=c.id) message_count,(SELECT message_first FROM profiles WHERE user_id=m.user_a) a_first,(SELECT message_first FROM profiles WHERE user_id=m.user_b) b_first FROM matches m JOIN conversations c ON c.match_id=m.id WHERE m.id=$1 AND $2 IN(m.user_a,m.user_b) AND m.status='active'",
        [id(r), u.id],
      )
    ).rows[0];
    if (!m) fail(404, "Match unavailable");
    const profile = (await profiles(query, [m.user_a === u.id ? m.user_b : m.user_a], u.id))[0];
    if (!profile) fail(404, "Match unavailable");
    const { a_first: _a, b_first: _b, ...rest } = m;
    return {
      ...rest,
      ...describeMatch(m, u.id),
      profile,
    };
  });
  // CODE-007: resolve the match (and peer) for a conversation id, so the chat
  // header works regardless of how many matches the user has.
  route(
    "GET",
    "/conversations/:id/match",
    async (r: FastifyRequest, _p: any, u: any) => {
      const m = (
        await query(
          `SELECT m.*,c.id conversation_id,(SELECT count(*)::int FROM messages mc WHERE mc.conversation_id=c.id) message_count,(SELECT message_first FROM profiles WHERE user_id=m.user_a) a_first,(SELECT message_first FROM profiles WHERE user_id=m.user_b) b_first,CASE WHEN m.user_a=$2 THEN m.user_b ELSE m.user_a END peer_id,(SELECT count(*)::int FROM messages msg WHERE msg.conversation_id=c.id AND msg.sender_id<>$2 AND NOT EXISTS(SELECT 1 FROM message_receipts mr WHERE mr.message_id=msg.id AND mr.user_id=$2 AND mr.read_at IS NOT NULL)) unread FROM matches m JOIN conversations c ON c.match_id=m.id WHERE c.id=$1 AND $2 IN(m.user_a,m.user_b) AND m.status='active'`,
          [id(r), u.id],
        )
      ).rows[0];
      if (!m) {
        // A match that ended (unmatch or block, by either person) answers plainly, so an open chat can say so and
        // stop asking. Who ended it and how is not said here.
        const ended = (
          await query(
            `SELECT c.id conversation_id,m.ended_at,p.name FROM matches m JOIN conversations c ON c.match_id=m.id
             JOIN profiles p ON p.user_id=CASE WHEN m.user_a=$2 THEN m.user_b ELSE m.user_a END
             WHERE c.id=$1 AND $2 IN(m.user_a,m.user_b) AND m.status IN('unmatched','blocked')`,
            [id(r), u.id],
          )
        ).rows[0];
        if (ended) return { ended: true, conversation_id: ended.conversation_id, ended_at: ended.ended_at, name: ended.name };
        fail(404, "Match unavailable");
      }
      const profile = (await profiles(query, [m.peer_id], u.id))[0];
      if (!profile) fail(404, "Match unavailable");
      const { a_first: _a, b_first: _b, ...rest } = m;
      return { ...rest, ...describeMatch(m, u.id), profile };
    },
  );
  route(
    "POST",
    "/matches/:id/extend",
    async (r: FastifyRequest, _p: any, u: any) => {
      const result = await transaction(async (q) => {
        const m = (
          await q(
            `SELECT m.*,c.id cid,(SELECT count(*)::int FROM messages WHERE conversation_id=c.id) message_count FROM matches m JOIN conversations c ON c.match_id=m.id WHERE m.id=$1 AND $2 IN(m.user_a,m.user_b) AND m.status='active' FOR UPDATE OF m`,
            [id(r), u.id],
          )
        ).rows[0];
        if (!m) fail(404, "Match unavailable");
        await member(q, m.cid, u.id);
        if (m.extended) fail(409, "This match has already been extended once");
        if (!canExtend(m, m.message_count))
          fail(
            409,
            matchState(m, m.message_count) === "expired"
              ? "This match has expired"
              : "This match does not need extending",
          );
        const updated = (
          await q(
            "UPDATE matches SET expires_at=expires_at+interval '72 hours',extended=true WHERE id=$1 RETURNING expires_at",
            [m.id],
          )
        ).rows[0];
        await audit(q, u.id, "match.extend", m.id);
        return { m, expires_at: updated.expires_at };
      });
      for (const who of [result.m.user_a, result.m.user_b])
        emit(who, { type: "refresh" });
      return { ok: true, expires_at: result.expires_at };
    },
  );
  route(
    "DELETE",
    "/matches/:id",
    async (r: FastifyRequest, _p: any, u: any) => {
      await transaction(async (q) => {
        const m = (
          await q(
            "SELECT * FROM matches WHERE id=$1 AND $2 IN(user_a,user_b)",
            [id(r), u.id],
          )
        ).rows[0];
        if (!m) fail(404, "Match unavailable");
        await pairlock(q, m.user_a, m.user_b);
        await q(
          "UPDATE matches SET status='unmatched',ended_at=now() WHERE id=$1",
          [m.id],
        );
        await audit(q, u.id, "unmatch", m.id);
        emit(m.user_a, { type: "refresh" });
        emit(m.user_b, { type: "refresh" });
      });
      return { ok: true };
    },
  );
  route("GET", "/conversations", async (r: FastifyRequest, p: any, u: any) => {
    return listMatches(r, u);
  });
  route(
    "POST",
    "/conversations",
    async (r: FastifyRequest, _p: any, u: any) => {
      const d = z.object({ matchId: uuid }).parse(body(r));
      const c = (
        await query(
          `SELECT c.id FROM conversations c JOIN matches m ON m.id=c.match_id WHERE m.id=$1 AND $2 IN(m.user_a,m.user_b) AND m.status='active'`,
          [d.matchId, u.id],
        )
      ).rows[0];
      if (!c) fail(404, "Match unavailable");
      await member(query, c.id, u.id);
      return c;
    },
  );
  route(
    "GET",
    "/conversations/:id/messages",
    async (r: FastifyRequest, _p: any, u: any) => {
      const cid = id(r);
      // A participant of a match that just ended gets an empty, closed answer rather than an error (an open chat
      // may ask once more in the moment it ends). Nothing from the ended chat is sent.
      const endedHere = (
        await query(
          `SELECT 1 FROM conversations c JOIN matches m ON m.id=c.match_id WHERE c.id=$1 AND $2 IN(m.user_a,m.user_b) AND m.status IN('unmatched','blocked')`,
          [cid, u.id],
        )
      ).rowCount;
      if (endedHere) return { items: [], ended: true };
      await member(query, cid, u.id);
      const [limit, offset] = page(r);
      const rows = (
        await query(
          `SELECT msg.*,mr.delivered_at,mr.read_at FROM messages msg LEFT JOIN message_receipts mr ON mr.message_id=msg.id AND mr.user_id<>msg.sender_id WHERE conversation_id=$1 ORDER BY msg.created_at DESC,msg.id DESC LIMIT $2 OFFSET $3`,
          [cid, limit, offset],
        )
      ).rows;
      return { items: rows.reverse() };
    },
  );
  route(
    "POST",
    "/conversations/:id/messages",
    async (r: FastifyRequest, reply: any, u: any) => {
      const cid = id(r);
      const d = z
        .object({ body: z.string().trim().min(1).max(2000), clientId: uuid, sendForReview: z.boolean().optional() })
        .parse(body(r));
      const result = await transaction(async (q): Promise<{ msg: any; peer: string } | { held: true }> => {
        const first = await member(q, cid, u.id);
        await pairlock(q, first.user_a, first.user_b);
        const m = await member(q, cid, u.id);
        const replay = (
          await q(
            "SELECT 1 FROM messages WHERE sender_id=$1 AND client_id=$2 AND conversation_id=$3",
            [u.id, d.clientId, cid],
          )
        ).rowCount;
        if (!replay && !(await messageAllowed(q, cid, u.id))) {
          const st = await conversationState(q, cid);
          if (matchState(st, st.message_count) === "expired")
            fail(410, "This match expired before anyone said hello");
          fail(
            403,
            "You both chose \"I message first\": the person who liked first sends the opening message",
          );
        }
        // Word filter for the sender's first message here: warn first, hold for staff if sent anyway.
        if (
          !replay &&
          !(await q("SELECT 1 FROM messages WHERE conversation_id=$1 AND sender_id=$2 LIMIT 1", [cid, u.id])).rowCount
        ) {
          const hits = await firstMessageHits(d.body);
          if (hits.length) {
            if (!d.sendForReview) fail(422, FIRST_MESSAGE_WARNING);
            await q(
              "INSERT INTO held_messages(conversation_id,sender_id,body,client_id,terms) VALUES($1,$2,$3,$4,$5) ON CONFLICT(sender_id,client_id) DO NOTHING",
              [cid, u.id, d.body, d.clientId, hits],
            );
            await audit(q, u.id, "message.held", cid);
            return { held: true };
          }
        }
        const msg = (
          await q(
            "INSERT INTO messages(conversation_id,sender_id,body,client_id) VALUES($1,$2,$3,$4) ON CONFLICT(sender_id,client_id) DO NOTHING RETURNING *",
            [cid, u.id, d.body, d.clientId],
          )
        ).rows[0];
        if (!msg) {
          const old = (
            await q(
              "SELECT * FROM messages WHERE sender_id=$1 AND client_id=$2 AND conversation_id=$3",
              [u.id, d.clientId, cid],
            )
          ).rows[0];
          if (!old) fail(409, "Message identifier already used");
          return { msg: old, peer: m.user_a === u.id ? m.user_b : m.user_a };
        }
        const peer = m.user_a === u.id ? m.user_b : m.user_a;
        await notify(q, peer, "message", "You have a new message", { peer: u.id, conversationId: cid });
        return { msg, peer };
      });
      if ("held" in result) {
        reply.code(202);
        return { held: true, message: FIRST_MESSAGE_HELD };
      }
      emit(result.peer, { type: "message", conversationId: cid });
      emit(u.id, { type: "message", conversationId: cid });
      reply.code(201);
      return result.msg;
    },
  );
  for (const action of ["read", "delivered"])
    route(
      "POST",
      "/conversations/:id/" + action,
      async (r: FastifyRequest, _p: any, u: any) => {
        const cid = id(r);
        const m = await member(query, cid, u.id);
        await query(
          `INSERT INTO message_receipts(message_id,user_id${action === "read" ? ",read_at" : ""}) SELECT id,$1${action === "read" ? ",now()" : ""} FROM messages WHERE conversation_id=$2 AND sender_id<>$1 ON CONFLICT(message_id,user_id) DO UPDATE SET ${action === "read" ? "read_at=now()" : "delivered_at=COALESCE(message_receipts.delivered_at,now())"}`,
          [u.id, cid],
        );
        emit(m.user_a === u.id ? m.user_b : m.user_a, {
          type: "receipt",
          conversationId: cid,
        });
        return { ok: true };
      },
    );
  route(
    "POST",
    "/users/:id/block",
    async (r: FastifyRequest, _p: any, u: any) => {
      const target = id(r);
      if (target === u.id) fail(400, "Cannot block yourself");
      await transaction(async (q) => {
        await pairlock(q, u.id, target);
        await q(
          "INSERT INTO blocks(actor_id,target_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
          [u.id, target],
        );
        await q(
          "UPDATE matches SET status='blocked',ended_at=now() WHERE user_a=least($1::uuid,$2::uuid) AND user_b=greatest($1::uuid,$2::uuid)",
          [u.id, target],
        );
        await audit(q, u.id, "block", target);
      });
      await shareBlock(u.id, target);
      emit(target, { type: "refresh" });
      return { ok: true };
    },
  );
  route("GET", "/blocks", async (_r: any, _p: any, u: any) => ({
    items: (
      await query(
        "SELECT b.target_id AS id,p.name FROM blocks b JOIN profiles p ON p.user_id=b.target_id WHERE b.actor_id=$1",
        [u.id],
      )
    ).rows,
  }));
  route(
    "DELETE",
    "/users/:id/block",
    async (r: FastifyRequest, _p: any, u: any) => {
      await query("DELETE FROM blocks WHERE actor_id=$1 AND target_id=$2", [
        u.id,
        id(r),
      ]);
      await shareUnblock(u.id, id(r));
      return { ok: true };
    },
  );
  route(
    "POST",
    "/users/:id/report",
    async (r: FastifyRequest, reply: any, u: any) => {
      const target = id(r);
      if (target === u.id) fail(400, "Cannot report yourself");
      const d = z
        .object({
          reason: z.string().trim().min(5).max(1500),
          category: z.enum(REPORT_CATEGORIES).default("other"),
        })
        .parse(body(r));
      const created = await query(
        "INSERT INTO reports(reporter_id,target_id,reason,category) VALUES($1,$2,$3,$4) RETURNING id",
        [u.id, target, d.reason, d.category],
      );
      // #mdp-moderation: report id, category and queue link only (never the reason or anyone's profile).
      void notifyDatingReport(String(created.rows[0]?.id ?? ""), d.category);
      reply.code(201);
      return { message: "Report submitted to our moderation team" };
    },
  );
  route("GET", "/verification", async (_r: any, _p: any, u: any) => ({
    verified: Boolean(
      (await query("SELECT verified FROM profiles WHERE user_id=$1", [u.id]))
        .rows[0]?.verified,
    ),
    latest:
      (
        await query(
          "SELECT id,status,created_at,reviewed_at FROM verification_records WHERE user_id=$1 AND kind='photo' ORDER BY created_at DESC LIMIT 1",
          [u.id],
        )
      ).rows[0] || null,
  }));
  route(
    "POST",
    "/verification/photo",
    async (r: FastifyRequest, reply: any, u: any) => {
      const d = z.object({ photoId: uuid }).parse(body(r));
      const rec = await transaction(async (q) => {
        await q("SELECT 1 FROM profiles WHERE user_id=$1 FOR UPDATE", [u.id]);
        if (
          (await q("SELECT verified FROM profiles WHERE user_id=$1", [u.id]))
            .rows[0]?.verified
        )
          fail(409, "Your profile is already verified");
        if (
          !(
            await q(
              "SELECT 1 FROM profile_photos WHERE id=$1 AND user_id=$2 AND moderation_status='approved'",
              [d.photoId, u.id],
            )
          ).rowCount
        )
          fail(400, "Choose one of your approved photos");
        if (
          (
            await q(
              "SELECT 1 FROM verification_records WHERE user_id=$1 AND kind='photo' AND status='pending'",
              [u.id],
            )
          ).rowCount
        )
          fail(409, "A verification request is already pending");
        const rec = (
          await q(
            "INSERT INTO verification_records(user_id,kind,status,photo_id) VALUES($1,'photo','pending',$2) RETURNING id,status,created_at",
            [u.id, d.photoId],
          )
        ).rows[0];
        await audit(q, u.id, "verification.request", rec.id);
        return rec;
      });
      reply.code(201);
      return rec;
    },
  );
  route(
    "PATCH",
    "/admin/verifications/:id",
    async (r: FastifyRequest, _p: any, u: any) => {
      if (u.role !== "admin") fail(403, "Administrator access required");
      const d = z
        .object({
          status: z.enum(["verified", "rejected"]),
          reason: z.string().trim().min(5).max(500),
        })
        .parse(body(r));
      let logged = "";
      await transaction(async (q) => {
        const rec = (
          await q(
            "UPDATE verification_records SET status=$1,reviewed_by=$2,reviewed_at=now() WHERE id=$3 AND status='pending' RETURNING user_id",
            [d.status, u.id, id(r)],
          )
        ).rows[0];
        if (!rec) fail(404, "Verification request unavailable");
        await q("UPDATE profiles SET verified=$1 WHERE user_id=$2", [
          d.status === "verified",
          rec.user_id,
        ]);
        await q(
          "INSERT INTO moderation_actions(admin_id,target_id,action,reason) VALUES($1,$2,$3,$4)",
          [u.id, rec.user_id, "verification." + d.status, d.reason],
        );
        await audit(q, u.id, "verification." + d.status, id(r));
        logged = rec.user_id;
        await notify(
          q,
          rec.user_id,
          "account",
          d.status === "verified"
            ? "Your photo verification was approved"
            : "Your photo verification was not approved. You can try again.",
          { href: "/dating/safety" },
        );
      });
      await staffLog(u, "verification." + d.status, logged, d.reason);
      return { ok: true };
    },
  );
  route("GET", "/notifications", async (r: FastifyRequest, _p: any, u: any) => {
    const [limit, offset] = page(r);
    return {
      items: (
        await query(
          "SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2 OFFSET $3",
          [u.id, limit, offset],
        )
      ).rows,
    };
  });
  route(
    "PATCH",
    "/notifications/:id/read",
    async (r: FastifyRequest, _p: any, u: any) => {
      await query(
        "UPDATE notifications SET read_at=now() WHERE id=$1 AND user_id=$2",
        [id(r), u.id],
      );
      return { ok: true };
    },
  );
  route("DELETE", "/account", async (r: FastifyRequest, reply: any, u: any) => {
    const d = z
      .object({
        confirmation: z.literal("DELETE"),
      })
      .parse(body(r));
    // Accounts are passwordless: the session plus the typed "DELETE" confirmation is the re-confirmation.
    // SEC-009 + owner decision: hidden at once, purged after a 30-day grace period (see ./purge.ts).
    await audit(query, u.id, "account.delete", u.id);
    const { scheduledFor } = await requestDatingDeletion(u.id);
    live.close(u.id);
    reply.clearCookie("sid", { path: "/" });
    return { ok: true, scheduledFor };
  });
  route("GET", "/subscriptions", async (_r: any, _p: any, u: any) => ({
    plan: await plan(u.id),
    // False during launch: every member has what the paid plans include, whatever their plan.
    limitsOn: planLimitsOn(),
    entitlements: (await query("SELECT * FROM entitlements")).rows,
    history: (
      await query(
        "SELECT id,plan,catalogue_version,status,expires_at,created_at FROM subscriptions WHERE user_id=$1 ORDER BY created_at DESC",
        [u.id],
      )
    ).rows,
    billingConfigured: Boolean(stripeTestKey() && process.env.STRIPE_PLUS_PRICE && process.env.STRIPE_PREMIUM_PRICE && process.env.STRIPE_WEBHOOK_SECRET),
  }));
  route(
    "POST",
    "/subscriptions/checkout",
    async (r: FastifyRequest, _p: any, u: any) => {
      const d = z.object({ plan: z.enum(["plus", "premium"]) }).parse(body(r));
      return (options.billingProvider?.() || billingProvider()).checkout(
        u,
        d.plan,
        origin,
      );
    },
  );
  // Raw webhook body must be retained for provider signature verification.
  app.addContentTypeParser(
    "application/json+stripe",
    { parseAs: "buffer" },
    (_r, b, done) => done(null, b),
  );
  app.post(
    "/api/v1/webhooks/billing",
    {
      config: { rawBody: true },
      preParsing: async (req, _reply, payload) => {
        const chunks: Buffer[] = [];
        let size = 0;
        for await (const c of payload) {
          size += c.length;
          if (size > 1048576) fail(413, "Billing payload too large");
          chunks.push(Buffer.from(c));
        }
        const raw = Buffer.concat(chunks);
        (req as any).stripeRaw = raw;
        const { Readable } = await import("node:stream");
        return Readable.from(raw);
      },
    },
    async (r) => {
      const provider = options.billingProvider?.() || billingProvider();
      let event: Stripe.Event;
      try {
        event = provider.verifyEvent(
          (r as any).stripeRaw,
          r.headers["stripe-signature"] as string,
        );
      } catch (e) {
        if (e instanceof BillingUnavailableError) throw e;
        fail(400, "Invalid billing signature");
      }
      // Shared Stripe account: events for other products are acknowledged and ignored.
      if (!isAppEvent(event!)) return { received: true, ignored: true };
      if (event!.livemode !== (billingMode() === "live"))
        fail(
          400,
          billingMode() === "live"
            ? "Only live events are accepted"
            : "Only sandbox events are accepted",
        );
      await transaction(async (q) => {
        if (
          !(
            await q(
              "INSERT INTO billing_events(id) VALUES($1) ON CONFLICT DO NOTHING RETURNING id",
              [event!.id],
            )
          ).rowCount
        )
          return;
        if (
(BILLING_EVENT_TYPES as readonly string[]).includes(event!.type)
        ) {
          const sub = await provider.subscription(
            (event!.data.object as any).id,
          );
          if (sub.metadata?.app !== APP_TAG)
            fail(400, "Subscription is not tagged for this app");
          const user = uuid.parse(sub.metadata.userId),
            tier = z.enum(["plus", "premium"]).parse(sub.metadata.plan);
          const expectedPrice =
            process.env[
              tier === "plus" ? "STRIPE_PLUS_PRICE" : "STRIPE_PREMIUM_PRICE"
            ];
          if (
            !expectedPrice ||
            sub.items.data[0]?.price.id !== expectedPrice ||
            sub.items.data.length !== 1
          )
            fail(400, "Subscription price does not match the plan");
          const expires = new Date(
            (sub.items.data[0]?.current_period_end || 0) * 1000,
          );
          await q(
            "INSERT INTO subscriptions(user_id,provider_id,plan,status,expires_at) VALUES($1,$2,$3,$4,$5) ON CONFLICT(provider_id) DO UPDATE SET plan=$3,status=$4,expires_at=$5",
            [user, sub.id, tier, sub.status, expires],
          );
          await notify(
            q,
            user,
            "account",
            "Your subscription status was updated",
            { href: "/dating/plans" },
          );
        }
      });
      return { received: true };
    },
  );
  route(
    "GET",
    "/admin/overview",
    async (r: FastifyRequest, _p: any, u: any) => {
      if (u.role !== "admin") fail(403, "Administrator access required");
      const search = z
        .string()
        .max(100)
        .parse((r.query as any).search || "");
      const photos = (
        await query(
          `SELECT f.id,f.user_id,f.moderation_status,p.name,c.result,c.scores,c.model
           FROM profile_photos f JOIN profiles p ON p.user_id=f.user_id
           LEFT JOIN photo_checks c ON c.photo_id=f.id
           WHERE ($1='pending' AND f.moderation_status='pending') OR c.result=$1
           ORDER BY (c.result='forbidden') DESC NULLS LAST, f.created_at, f.id LIMIT 51 OFFSET $2`,
          [z.enum(["pending","safe","doubtful","forbidden"]).parse((r.query as any).result ?? "pending"),
           z.coerce.number().int().nonnegative().parse((r.query as any).offset ?? 0)],
        )
      ).rows;
      return {
        users: (
          await query(
            "SELECT u.id,u.email,u.status,u.role,u.created_at,p.name FROM users u JOIN profiles p ON p.user_id=u.id WHERE u.email ILIKE $1 OR p.name ILIKE $1 ORDER BY u.created_at DESC LIMIT 50",
            ["%" + search + "%"],
          )
        ).rows,
        pendingPhotos: photos.slice(0, 50),
        hasMorePhotos: photos.length > 50,
        reports: (
          await query(
            "SELECT r.*,t.name AS target_name,tu.status AS target_status,w.name AS reporter_name FROM reports r LEFT JOIN profiles t ON t.user_id=r.target_id LEFT JOIN users tu ON tu.id=r.target_id LEFT JOIN profiles w ON w.user_id=r.reporter_id ORDER BY (r.status='open') DESC,r.created_at DESC LIMIT 50",
          )
        ).rows,
        pendingVerifications: (
          await query(
            "SELECT v.id,v.user_id,v.photo_id,v.created_at,p.name FROM verification_records v JOIN profiles p ON p.user_id=v.user_id WHERE v.kind='photo' AND v.status='pending' ORDER BY v.created_at LIMIT 50",
          )
        ).rows,
        heldMessages: (
          await query(
            "SELECT h.id,h.sender_id,h.body,h.terms,h.created_at,p.name AS sender_name FROM held_messages h LEFT JOIN profiles p ON p.user_id=h.sender_id ORDER BY h.created_at LIMIT 50",
          )
        ).rows,
        audit: (
          await query("SELECT * FROM audit_events ORDER BY id DESC LIMIT 50")
        ).rows,
        subscriptions: (
          await query(
            "SELECT id,user_id,plan,status,expires_at FROM subscriptions ORDER BY created_at DESC LIMIT 50",
          )
        ).rows,
        stats: (
          await query(
            `SELECT (SELECT count(*) FROM users)::int users,(SELECT count(*) FROM matches WHERE status='active')::int matches,(SELECT count(*) FROM messages)::int messages,(SELECT count(*) FROM reports WHERE status='open')::int reports`,
          )
        ).rows[0],
      };
    },
  );
  route(
    "POST",
    "/admin/users/:id/status",
    async (r: FastifyRequest, _p: any, u: any) => {
      if (u.role !== "admin") fail(403, "Administrator access required");
      const target = id(r);
      if (target === u.id) fail(400, "Cannot moderate your own account");
      const d = z
        .object({
          status: z.enum(["active", "suspended"]),
          reason: z.string().trim().min(5).max(500),
        })
        .parse(body(r));
      await transaction(async (q) => {
        const changed = await q(
          "UPDATE users SET status=$1 WHERE id=$2 AND status<>'deleted' RETURNING id",
          [d.status, target],
        );
        if (!changed.rowCount) fail(404, "User unavailable");
        await q(
          "INSERT INTO moderation_actions(admin_id,target_id,action,reason) VALUES($1,$2,$3,$4)",
          [u.id, target, d.status, d.reason],
        );
        await audit(q, u.id, "moderation." + d.status, target);
        if (d.status === "suspended")
          await q("DELETE FROM user_sessions WHERE user_id=$1", [target]);
      });
      live.close(target);
      await staffLog(u, "member." + d.status, target, d.reason);
      return { ok: true };
    },
  );
  route(
    "PATCH",
    "/admin/photos/:id",
    async (r: FastifyRequest, _p: any, u: any) => {
      if (u.role !== "admin") fail(403, "Administrator access required");
      const d = z
        .object({
          status: z.enum(["approved", "rejected"]),
          reason: z.string().trim().min(5).max(500),
        })
        .parse(body(r));
      await transaction(async (q) => {
        const photo = (
          await q(
            "UPDATE profile_photos SET moderation_status=$1 WHERE id=$2 RETURNING user_id",
            [d.status, id(r)],
          )
        ).rows[0];
        if (!photo) fail(404, "Photo unavailable");
        if (d.status === "rejected")
          await q(
            "UPDATE profiles SET complete=false WHERE user_id=$1 AND NOT EXISTS(SELECT 1 FROM profile_photos WHERE user_id=$1 AND moderation_status='approved')",
            [photo.user_id],
          );
        await q(
          "INSERT INTO moderation_actions(admin_id,target_id,action,reason) VALUES($1,$2,$3,$4)",
          [u.id, photo.user_id, "photo." + d.status, d.reason],
        );
        await audit(q, u.id, "photo." + d.status, id(r));
        // One notice per decision, saying what it means for this member and where to go next.
        if (d.status === "approved") {
          const state = (await q("SELECT complete, onboarding_step>=13 AS asked FROM profiles WHERE user_id=$1", [photo.user_id])).rows[0];
          // The member already asked to publish and only this check was missing: the profile goes live now.
          if (state && !state.complete && state.asked && (await readyToPublish(q, photo.user_id))) {
            await q("UPDATE profiles SET complete=true,updated_at=now() WHERE user_id=$1", [photo.user_id]);
            await notify(q, photo.user_id, "account", "Your dating profile is live. People can now find you in Discover.", { href: "/dating/discover" });
          } else if (state && !state.complete)
            await notify(q, photo.user_id, "account", "Your photo is approved. Finish your dating profile.", { href: "/dating/onboarding" });
          else await notify(q, photo.user_id, "account", "Your new photo is approved and shows on your profile.", { href: "/dating/profile" });
        } else
          await notify(q, photo.user_id, "account", "A photo wasn't approved, so it isn't shown. You can add another.", {
            href: "/dating/profile/edit#dps-photos",
          });
      });
      await staffLog(u, "photo." + d.status, id(r), d.reason);
      return { ok: true };
    },
  );
  // A held first message: "released" delivers it as if just sent (only while the match is still open), "discarded"
  // drops it. The held copy is deleted either way; the decision is kept in the audit log.
  route(
    "PATCH",
    "/admin/held-messages/:id",
    async (r: FastifyRequest, _p: any, u: any) => {
      if (u.role !== "admin") fail(403, "Administrator access required");
      const d = z.object({ status: z.enum(["released", "discarded"]) }).parse(body(r));
      const out = await transaction(async (q) => {
        const h = (await q("DELETE FROM held_messages WHERE id=$1 RETURNING *", [id(r)])).rows[0];
        if (!h) fail(404, "This message was already handled");
        const m = (
          await q(
            "SELECT m.user_a,m.user_b FROM conversations c JOIN matches m ON m.id=c.match_id WHERE c.id=$1 AND m.status='active'",
            [h.conversation_id],
          )
        ).rows[0];
        const deliver = d.status === "released" && !!m;
        if (deliver) {
          await q(
            "INSERT INTO messages(conversation_id,sender_id,body,client_id) VALUES($1,$2,$3,$4) ON CONFLICT(sender_id,client_id) DO NOTHING",
            [h.conversation_id, h.sender_id, h.body, h.client_id],
          );
          await notify(q, m.user_a === h.sender_id ? m.user_b : m.user_a, "message", "You have a new message", {
            peer: h.sender_id,
            conversationId: h.conversation_id,
          });
        }
        await audit(q, u.id, "moderation.held_message." + (deliver ? "released" : "discarded"), h.sender_id);
        return { delivered: deliver, conversation: h.conversation_id, users: m ? [m.user_a, m.user_b] : [] };
      });
      for (const who of out.users) emit(who, { type: "message", conversationId: out.conversation });
      await staffLog(u, "held_message." + (out.delivered ? "released" : "discarded"), id(r));
      return { ok: true, delivered: out.delivered };
    },
  );
  route(
    "PATCH",
    "/admin/reports/:id",
    async (r: FastifyRequest, _p: any, u: any) => {
      if (u.role !== "admin") fail(403, "Administrator access required");
      const d = z
        .object({ status: z.enum(["reviewed", "dismissed"]) })
        .parse(body(r));
      await transaction(async (q) => {
        const done = await q("UPDATE reports SET status=$1 WHERE id=$2", [d.status, id(r)]);
        if (!done.rowCount) fail(404, "Report unavailable");
        await audit(q, u.id, "report." + d.status, id(r));
      });
      await staffLog(u, "report." + d.status, id(r));
      return { ok: true };
    },
  );
  app.get("/api/v1/ws", { websocket: true }, async (socket, r) => {
    try {
      if (r.headers.origin !== origin) {
        socket.close(1008, "Origin rejected");
        return;
      }
      const u = await getUser(r);
      live.add(u.id, socket, r);
      let last = 0;
      socket.on("message", async (raw) => {
        try {
          await getUser(r);
          const now = Date.now();
          if (now - last < 600) return;
          last = now;
          const d = z
            .object({ type: z.literal("typing"), conversationId: uuid })
            .parse(JSON.parse(raw.toString()));
          const m = await member(query, d.conversationId, u.id);
          emit(m.user_a === u.id ? m.user_b : m.user_a, {
            type: "typing",
            conversationId: d.conversationId,
          });
        } catch {
          socket.send(
            JSON.stringify({ type: "error", message: "Action unavailable" }),
          );
        }
      });
      socket.send(JSON.stringify({ type: "connected" }));
    } catch {
      socket.close(1008, "Sign in required");
    }
  });
  if (production && !unifiedEnabled()) {
    await app.register(staticPlugin, { root: path.resolve("dist") });
    app.setNotFoundHandler((r, reply) =>
      r.url.startsWith("/api/")
        ? reply.code(404).send({ error: "Not found" })
        : reply.sendFile("index.html"),
    );
  }
  return app;
}
