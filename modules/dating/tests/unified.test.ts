import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";
import bcrypt from "bcryptjs";
import type { FastifyRequest } from "fastify";
const base =
  process.env.DATING_DATABASE_URL ||
  "postgres://pairly:pairly_local@127.0.0.1:55439/pairly";
const admin = new pg.Pool({ connectionString: base });
const stamp = randomUUID().replaceAll("-", "");
const datingSchema = "identity_d_" + stamp,
  socialSchema = "identity_s_" + stamp;
await admin.query(`CREATE SCHEMA ${datingSchema}`);
await admin.query(`CREATE SCHEMA ${socialSchema}`);
const scoped = (schema: string) => {
  const u = new URL(base);
  u.searchParams.set("options", `-c search_path=${schema},public`);
  return u.toString();
};
process.env.DATABASE_URL = scoped(datingSchema);
process.env.UNIFIED_DATABASE_URL = scoped(socialSchema);
const social = new pg.Pool({
  connectionString: process.env.UNIFIED_DATABASE_URL,
});
await social.query(
  `CREATE TABLE "User"(id text PRIMARY KEY,email text NOT NULL,name text NOT NULL,role text DEFAULT 'SUBSCRIBER',"emailVerifiedAt" timestamptz,"ageConfirmedAt" timestamptz DEFAULT now(),suspended boolean NOT NULL DEFAULT false);CREATE TABLE "Session"(id text PRIMARY KEY,"userId" text REFERENCES "User", "tokenHash" text UNIQUE,"expiresAt" timestamptz,"staffVerifiedAt" timestamp(3));CREATE TABLE "UserBlock"(id text PRIMARY KEY,"blockerId" text NOT NULL REFERENCES "User" ON DELETE CASCADE,"blockedId" text NOT NULL REFERENCES "User" ON DELETE CASCADE,"createdAt" timestamptz NOT NULL DEFAULT now(),"updatedAt" timestamptz NOT NULL,UNIQUE("blockerId","blockedId"));CREATE TABLE "Notification"(id text PRIMARY KEY,"userId" text NOT NULL REFERENCES "User" ON DELETE CASCADE,type text NOT NULL,text text NOT NULL,href text NOT NULL,"readAt" timestamptz,"createdAt" timestamptz NOT NULL DEFAULT now(),"updatedAt" timestamptz NOT NULL)`,
);
const { query, pool } = await import("../src/server/db.ts");
const { hash, passwordHash } = await import("../src/server/security.ts");
const {
  unifiedUser,
  unifiedBootstrap,
  enrollUnified,
  firstName,
  sharedIdentity,
  sharedEligibleIds,
  closeUnifiedPool,
  backfillSharedBlocks,
  mirrorToBell,
} = await import("../src/server/unified.ts");
await query(await readFile("migrations/001_initial.sql", "utf8"));
await query(await readFile("migrations/002_unified_identity.sql", "utf8"));
await query(await readFile("migrations/003_intentions_prompts_safety.sql", "utf8"));
await query(await readFile("migrations/004_account_deletion.sql", "utf8"));
await query(await readFile("migrations/005_shared_blocks.sql", "utf8"));
await query(await readFile("migrations/006_age_gate_locks.sql", "utf8"));
await query(await readFile("migrations/008_plan_catalogue.sql", "utf8"));
await query(await readFile("migrations/009_held_first_messages.sql", "utf8"));
await query(await readFile("migrations/010_photo_checks.sql", "utf8"));
const password = "ControlledIdentity!2026";
async function person(
  email = "social-" + randomUUID() + "@example.test",
  verified = true,
) {
  const id = randomUUID(),
    sid = randomUUID();
  await social.query(
    `INSERT INTO "User"(id,email,name,"emailVerifiedAt") VALUES($1,$2,'Social person',$3)`,
    [id, email, verified ? new Date() : null],
  );
  await social.query(
    `INSERT INTO "Session" VALUES($1,$2,$3,now()+interval '1 day')`,
    [randomUUID(), id, hash(sid)],
  );
  return {
    id,
    sid,
    req: { cookies: { fo_session: sid } } as unknown as FastifyRequest,
  };
}
async function legacy(email: string) {
  return (
    await query(
      "INSERT INTO users(email,password_hash,dob,email_verified) VALUES($1,$2,'1995-03-04',true) RETURNING id",
      [email, passwordHash(password)],
    )
  ).rows[0].id as string;
}
async function rejected(fn: () => Promise<unknown>, code: number) {
  await assert.rejects(fn, (e: any) => e.statusCode === code);
}
after(async () => {
  await closeUnifiedPool();
  await pool.end();
  await social.end();
  await admin.query(`DROP SCHEMA ${datingSchema} CASCADE`);
  await admin.query(`DROP SCHEMA ${socialSchema} CASCADE`);
  await admin.end();
});

test("shared session is required; sid and client identity cannot bypass the social account", async () => {
  await rejected(
    () =>
      sharedIdentity({
        cookies: { sid: "not-a-social-session" },
      } as unknown as FastifyRequest),
    401,
  );
  await rejected(
    () =>
      sharedIdentity({
        cookies: { fo_session: "fabricated" },
      } as unknown as FastifyRequest),
    401,
  );
  const p = await person();
  assert.equal((await unifiedBootstrap(p.req)).enrollmentRequired, true);
  await rejected(() => unifiedUser(p.req), 409);
});
test("equal email never auto-links to a standalone dating account; there is no credential linking", async () => {
  const email = "collision-" + stamp + "@example.test";
  await legacy(email);
  const p = await person(email);
  assert.equal((await unifiedBootstrap(p.req)).enrollmentRequired, true);
  assert.equal(
    (await query("SELECT count(*) n FROM identity_links")).rows[0].n,
    "0",
  );
});
test("adult enrollment persists an explicit identity mapping; birthday and concurrent duplicate guards hold", async () => {
  const p = await person();
  await rejected(
    () => enrollUnified(p.req, new Date().toISOString().slice(0, 10)),
    400,
  );
  await rejected(() => enrollUnified(p.req, "invalid"), 400);
  const results = await Promise.allSettled([
    enrollUnified(p.req, "1996-01-05"),
    enrollUnified(p.req, "1996-01-05"),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const u = await unifiedUser(p.req);
  assert.equal(
    (
      await query("SELECT count(*) n FROM identity_links WHERE fo_user_id=$1", [
        p.id,
      ])
    ).rows[0].n,
    "1",
  );
  assert.equal(
    (await query("SELECT name FROM profiles WHERE user_id=$1", [u.id])).rows[0]
      .name,
    "Social",
  );
  assert.ok(u.email_verified);
  assert.equal(u.role, "user");
  assert.equal((await unifiedBootstrap(p.req)).enrollmentRequired, false);
});
test("an under-18 birth date locks dating for the account; retrying with an adult date is refused", async () => {
  const p = await person();
  const minor = new Date();
  minor.setUTCFullYear(minor.getUTCFullYear() - 15);
  await rejected(() => enrollUnified(p.req, minor.toISOString().slice(0, 10)), 403);
  await rejected(() => enrollUnified(p.req, "1990-06-01"), 403);
  const boot = await unifiedBootstrap(p.req);
  assert.match(String(boot.ageLocked), /only for adults aged 18 and over/);
  assert.equal(
    (await query("SELECT count(*) n FROM identity_links WHERE fo_user_id=$1", [p.id])).rows[0].n,
    "0",
  );
  // Typos (today's date: age 0) only ask to check the date and do not lock.
  const typo = await person();
  await rejected(() => enrollUnified(typo.req, new Date().toISOString().slice(0, 10)), 400);
  assert.equal((await unifiedBootstrap(typo.req)).ageLocked, null);
  await enrollUnified(typo.req, "1990-06-01");
  // After staff lift the lock, the adult date is accepted.
  await query("DELETE FROM age_gate_locks WHERE fo_user_id=$1", [p.id]);
  await enrollUnified(p.req, "1990-06-01");
  assert.equal((await unifiedBootstrap(p.req)).enrollmentRequired, false);
});
test("new enrollment with an existing matching email creates a separate identity instead of taking over data", async () => {
  const email = "not-linked-" + stamp + "@example.test",
    old = await legacy(email),
    p = await person(email);
  const created = await enrollUnified(p.req, "1995-01-05");
  assert.notEqual(created.id, old);
  assert.equal((await unifiedUser(p.req)).id, created.id);
  assert.equal(
    (await query("SELECT 1 FROM identity_links WHERE dating_user_id=$1", [old]))
      .rowCount,
    0,
  );
});
test("shared email verification and admin role stay authoritative without granting legacy admin rights", async () => {
  const p = await person(undefined, false);
  await enrollUnified(p.req, "1995-01-01");
  let u = await unifiedUser(p.req);
  assert.equal(u.email_verified, false);
  await social.query(
    `UPDATE "User" SET "emailVerifiedAt"=now(),role='ADMIN' WHERE id=$1`,
    [p.id],
  );
  u = await unifiedUser(p.req);
  assert.equal(u.email_verified, true);
  // F054: admin rights also need a staff confirmation code from the last 12 hours on this session.
  assert.equal(u.role, "user");
  const confirmed = (age: string) =>
    social.query(`UPDATE "Session" SET "staffVerifiedAt"=(now() AT TIME ZONE 'UTC') - $2::interval WHERE "userId"=$1`, [p.id, age]);
  await confirmed("11 hours");
  u = await unifiedUser(p.req);
  assert.equal(u.role, "admin");
  await confirmed("13 hours");
  assert.equal((await unifiedUser(p.req)).role, "user");
  await confirmed("0 seconds");
  await social.query(
    `UPDATE "User" SET "emailVerifiedAt"=NULL,role='SUBSCRIBER' WHERE id=$1`,
    [p.id],
  );
  u = await unifiedUser(p.req);
  assert.equal(u.email_verified, false);
  assert.equal(u.role, "user");
});
test("shared logout, expiry and suspension revoke dating access immediately and hide linked candidates", async () => {
  const p = await person();
  await enrollUnified(p.req, "1995-01-01");
  const u = await unifiedUser(p.req);
  assert.deepEqual(await sharedEligibleIds([u.id]), [u.id]);
  await social.query('UPDATE "User" SET suspended=true WHERE id=$1', [p.id]);
  await rejected(() => unifiedUser(p.req), 401);
  assert.deepEqual(await sharedEligibleIds([u.id]), []);
  await social.query('UPDATE "User" SET suspended=false WHERE id=$1', [p.id]);
  await social.query(
    'UPDATE "Session" SET "expiresAt"=now()-interval \'1 second\' WHERE "userId"=$1',
    [p.id],
  );
  await rejected(() => unifiedUser(p.req), 401);
  await social.query(
    'UPDATE "Session" SET "expiresAt"=now()+interval \'1 day\' WHERE "userId"=$1',
    [p.id],
  );
  await social.query('DELETE FROM "Session" WHERE "userId"=$1', [p.id]);
  await rejected(() => unifiedUser(p.req), 401);
});
test("dating-only suspension cannot be bypassed by a valid shared session or new enrollment", async () => {
  const p = await person();
  const d = await enrollUnified(p.req, "1995-01-01");
  await query("UPDATE users SET status='suspended' WHERE id=$1", [d.id]);
  await rejected(() => unifiedUser(p.req), 403);
  await rejected(() => unifiedBootstrap(p.req), 403);
  await rejected(() => enrollUnified(p.req, "1995-01-01"), 409);
});

test("unified HTTP endpoints reject standalone login and invalidate social logout across domains", async () => {
  const { buildApp } = await import("../src/server/app.ts");
  const app = await buildApp();
  const p = await person();
  const headers = {
    origin: process.env.APP_ORIGIN || "http://127.0.0.1:5179",
    cookie: "fo_session=" + p.sid,
  };
  try {
    let r = await app.inject({
      method: "GET",
      url: "/api/v1/unified/me",
      headers,
    });
    assert.equal(r.statusCode, 200);
    assert.equal(r.json().enrollmentRequired, true);
    r = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      headers,
      payload: { email: "not-used@example.test", password },
    });
    assert.equal(r.statusCode, 404);
    r = await app.inject({
      method: "POST",
      url: "/api/v1/unified/link",
      headers,
      payload: { email: "not-used@example.test", password },
    });
    assert.equal(r.statusCode, 404);
    r = await app.inject({
      method: "POST",
      url: "/api/v1/unified/enroll",
      headers,
      payload: { dob: "1995-01-01" },
    });
    assert.equal(r.statusCode, 200, r.body);
    r = await app.inject({ method: "GET", url: "/api/v1/profile/me", headers });
    assert.equal(r.statusCode, 200, r.body);
    assert.equal(r.json().email, (await sharedIdentity(p.req)).email);
    await social.query('DELETE FROM "Session" WHERE "userId"=$1', [p.id]);
    r = await app.inject({ method: "GET", url: "/api/v1/profile/me", headers });
    assert.equal(r.statusCode, 401, r.body);
  } finally {
    await app.close();
  }
});

test("revoked shared session closes its dating WebSocket before a new private event is delivered", async () => {
  const { buildApp } = await import("../src/server/app.ts");
  const { default: WebSocket } = await import("ws");
  const app = await buildApp();
  await app.listen({ host: "127.0.0.1", port: 0 });
  const address = app.server.address() as { port: number };
  const a = await person(),
    b = await person();
  const ua = await enrollUnified(a.req, "1995-01-01"),
    ub = await enrollUnified(b.req, "1995-01-01");
  const m = (
    await query(
      "INSERT INTO matches(user_a,user_b) VALUES(least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid)) RETURNING id",
      [ua.id, ub.id],
    )
  ).rows[0];
  const c = (
    await query("INSERT INTO conversations(match_id) VALUES($1) RETURNING id", [
      m.id,
    ])
  ).rows[0];
  const origin = process.env.APP_ORIGIN || "http://127.0.0.1:5179";
  const socket = new WebSocket(
    "ws://127.0.0.1:" + address.port + "/api/v1/ws",
    { headers: { origin, cookie: "fo_session=" + b.sid } },
  );
  const events: any[] = [];
  socket.on("message", (raw) => events.push(JSON.parse(raw.toString())));
  try {
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(
        () => reject(new Error("socket did not connect")),
        5000,
      );
      socket.on("message", (raw) => {
        if (JSON.parse(raw.toString()).type === "connected") {
          clearTimeout(t);
          resolve();
        }
      });
      socket.on("error", reject);
    });
    await social.query('DELETE FROM "Session" WHERE "userId"=$1', [b.id]);
    const closed = new Promise<number>((resolve, reject) => {
      const t = setTimeout(
        () => reject(new Error("revoked socket was not closed")),
        5000,
      );
      socket.on("close", (code) => {
        clearTimeout(t);
        resolve(code);
      });
    });
    const response = await app.inject({
      method: "POST",
      url: `/api/v1/conversations/${c.id}/messages`,
      headers: { origin, cookie: "fo_session=" + a.sid },
      payload: {
        body: "Controlled test message after peer logout",
        clientId: randomUUID(),
      },
    });
    assert.equal(response.statusCode, 201, response.body);
    assert.equal(await closed, 1008);
    assert.equal(
      events.some((e) => e.type === "message"),
      false,
    );
  } finally {
    socket.close();
    await app.close();
  }
});

// ---- Unified blocks and the shared bell (migration 005) ----
async function matchedPair() {
  const a = await person(),
    b = await person();
  const ua = await enrollUnified(a.req, "1995-01-01"),
    ub = await enrollUnified(b.req, "1995-01-01");
  const m = (
    await query(
      "INSERT INTO matches(user_a,user_b) VALUES(least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid)) RETURNING id",
      [ua.id, ub.id],
    )
  ).rows[0];
  const c = (await query("INSERT INTO conversations(match_id) VALUES($1) RETURNING id", [m.id])).rows[0];
  return { a, b, ua: ua.id as string, ub: ub.id as string, matchId: m.id as string, cid: c.id as string };
}
const sharedBlocks = async (blocker: string, blocked: string) =>
  (await social.query('SELECT 1 FROM "UserBlock" WHERE "blockerId"=$1 AND "blockedId"=$2', [blocker, blocked])).rowCount;
const localBlocks = async (actor: string, target: string) =>
  (await query("SELECT 1 FROM blocks WHERE actor_id=$1 AND target_id=$2", [actor, target])).rowCount;

test("a block made in the social app blocks dating messages both ways, and unblocking there lifts it", async () => {
  const { buildApp } = await import("../src/server/app.ts");
  const app = await buildApp();
  const origin = process.env.APP_ORIGIN || "http://127.0.0.1:5179";
  const p = await matchedPair();
  const send = (who: typeof p.a) =>
    app.inject({
      method: "POST",
      url: `/api/v1/conversations/${p.cid}/messages`,
      headers: { origin, cookie: "fo_session=" + who.sid },
      payload: { body: "hello", clientId: randomUUID() },
    });
  try {
    assert.equal((await send(p.a)).statusCode, 201);
    await social.query(`INSERT INTO "UserBlock" VALUES($1,$2,$3,now(),now())`, [randomUUID(), p.a.id, p.b.id]);
    // The blocked person is refused too (sync runs on their own request), not only the blocker.
    assert.equal((await send(p.b)).statusCode, 404);
    assert.equal((await send(p.a)).statusCode, 404);
    assert.equal(await localBlocks(p.ua, p.ub), 1);
    const profile = await app.inject({ method: "GET", url: `/api/v1/discovery/${p.ua}`, headers: { origin, cookie: "fo_session=" + p.b.sid } });
    assert.notEqual(profile.statusCode, 200);
    await social.query('DELETE FROM "UserBlock" WHERE "blockerId"=$1', [p.a.id]);
    await unifiedUser(p.a.req);
    assert.equal(await localBlocks(p.ua, p.ub), 0);
  } finally {
    await app.close();
  }
});

test("a block made in dating is written to the shared UserBlock table and an unblock removes it", async () => {
  const { buildApp } = await import("../src/server/app.ts");
  const app = await buildApp();
  const origin = process.env.APP_ORIGIN || "http://127.0.0.1:5179";
  const p = await matchedPair();
  const headers = { origin, cookie: "fo_session=" + p.b.sid };
  try {
    let r = await app.inject({ method: "POST", url: `/api/v1/users/${p.ua}/block`, headers, payload: {} });
    assert.equal(r.statusCode, 200, r.body);
    assert.equal(await sharedBlocks(p.b.id, p.a.id), 1);
    // A later sync must keep it (it is synced, and present in UserBlock).
    await unifiedUser(p.a.req);
    assert.equal(await localBlocks(p.ub, p.ua), 1);
    r = await app.inject({ method: "DELETE", url: `/api/v1/users/${p.ua}/block`, headers });
    assert.equal(r.statusCode, 200, r.body);
    assert.equal(await sharedBlocks(p.b.id, p.a.id), 0);
  } finally {
    await app.close();
  }
});

test("backfill copies existing blocks in both directions and never drops pre-migration dating blocks", async () => {
  const p = await matchedPair(),
    q = await matchedPair();
  // Pre-migration dating block (shared_synced_at NULL) and a social-only block.
  await query("INSERT INTO blocks(actor_id,target_id) VALUES($1,$2)", [p.ua, p.ub]);
  await social.query(`INSERT INTO "UserBlock" VALUES($1,$2,$3,now(),now())`, [randomUUID(), q.b.id, q.a.id]);
  await backfillSharedBlocks();
  assert.equal(await sharedBlocks(p.a.id, p.b.id), 1);
  assert.equal(await localBlocks(p.ua, p.ub), 1);
  assert.equal(await localBlocks(q.ub, q.ua), 1);
  assert.equal((await query("SELECT status FROM matches WHERE id=$1", [q.matchId])).rows[0].status, "blocked");
  await backfillSharedBlocks(); // idempotent
  assert.equal((await social.query('SELECT count(*)::int n FROM "UserBlock" WHERE "blockerId"=$1', [p.a.id])).rows[0].n, 1);
});

test("shared bell: anonymous likes, named matches, one grouped item per dating conversation, account updates with their link", async () => {
  const p = await matchedPair();
  await query("UPDATE profiles SET name='Alex' WHERE user_id=$1", [p.ub]);
  await mirrorToBell(p.ua, "like", { peer: p.ub });
  await mirrorToBell(p.ua, "match", { peer: p.ub });
  for (let i = 0; i < 3; i++) await mirrorToBell(p.ua, "message", { peer: p.ub, conversationId: p.cid });
  await mirrorToBell(p.ua, "account"); // nothing to say: no item
  await mirrorToBell(p.ua, "account", { text: "Your new photo is approved and shows on your profile.", href: "/dating/profile" });
  const rows = async () =>
    (await social.query('SELECT type,href,text FROM "Notification" WHERE "userId"=$1 ORDER BY type', [p.a.id])).rows;
  assert.deepEqual(await rows(), [
    { type: "dating_account", href: "/dating/profile", text: "Dating: Your new photo is approved and shows on your profile." },
    { type: "dating_like", href: "/dating/likes", text: "Dating: Someone liked you" },
    { type: "dating_match", href: "/dating/matches", text: "Dating: You matched with Alex" },
    { type: "dating_message", href: "/dating/messages/" + p.cid, text: "Dating: 3 new messages from Alex" },
  ]);
  // Once read, the next message starts a fresh item.
  await social.query(`UPDATE "Notification" SET "readAt"=now() WHERE "userId"=$1`, [p.a.id]);
  await mirrorToBell(p.ua, "message", { peer: p.ub, conversationId: p.cid });
  const unread = (await social.query(`SELECT text FROM "Notification" WHERE "userId"=$1 AND "readAt" IS NULL`, [p.a.id])).rows;
  assert.deepEqual(unread, [{ text: "Dating: 1 new message from Alex" }]);
});

test("staff moderate dating from the console host without a dating profile, within their tier", async () => {
  const { buildApp } = await import("../src/server/app.ts");
  const app = await buildApp();
  await social.query(
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "staffRole" text;CREATE TABLE IF NOT EXISTS "AuditLog"(id text PRIMARY KEY,"actorId" text,action text NOT NULL,"targetId" text NOT NULL,detail text NOT NULL,"createdAt" timestamptz NOT NULL,"updatedAt" timestamptz NOT NULL)`,
  );
  const [moderator, support, member, reported] = await Promise.all([person(), person(), person(), person()]);
  await social.query(`UPDATE "User" SET role='ADMIN',"staffRole"='MODERATOR' WHERE id=$1`, [moderator.id]);
  await social.query(`UPDATE "User" SET role='ADMIN',"staffRole"='SUPPORT' WHERE id=$1`, [support.id]);
  const target = await enrollUnified(reported.req, "1995-01-01");
  const report = (
    await query("INSERT INTO reports(target_id,reason) VALUES($1,'Photos look fake') RETURNING id", [target.id])
  ).rows[0].id;
  const site = new URL(process.env.APP_ORIGIN || "http://127.0.0.1:5179");
  const consoleOrigin = `${site.protocol}//${process.env.ADMIN_HOST || "admin.meet-date-party.com"}${site.port ? ":" + site.port : ""}`;
  const call = (who: { sid: string }, method: "GET" | "PATCH" | "POST", url: string, payload?: object, origin = consoleOrigin) =>
    app.inject({ method, url: "/api/v1" + url, headers: { origin, cookie: "fo_session=" + who.sid }, payload });
  try {
    // F054: staff without a fresh confirmation code on their session are refused.
    assert.equal((await call(support, "GET", "/admin/overview")).statusCode, 403);
    await social.query(`UPDATE "Session" SET "staffVerifiedAt"=now() AT TIME ZONE 'UTC' WHERE "userId" = ANY($1)`, [[support.id, moderator.id]]);
    const seen = await call(support, "GET", "/admin/overview");
    assert.equal(seen.statusCode, 200, seen.body);
    assert.equal(seen.json().reports.find((r: any) => r.id === report).target_name, "Social");
    assert.equal((await call(member, "GET", "/admin/overview")).statusCode, 403);
    // Support may look but not decide.
    assert.equal((await call(support, "PATCH", "/admin/reports/" + report, { status: "reviewed" })).statusCode, 403);
    // The console host is trusted for moderation only, and other sites never.
    assert.equal((await call(moderator, "PATCH", "/admin/reports/" + report, { status: "reviewed" }, "https://evil.test")).statusCode, 403);
    assert.equal((await call(reported, "PATCH", "/profile/preferences", {})).statusCode, 403);
    assert.equal((await call(moderator, "PATCH", "/admin/reports/" + report, { status: "reviewed" })).statusCode, 200);
    const done = await call(moderator, "POST", `/admin/users/${target.id}/status`, { status: "suspended", reason: "Repeated fake photos" });
    assert.equal(done.statusCode, 200, done.body);
    await rejected(() => unifiedUser(reported.req), 403);
    const log = (await social.query(`SELECT action,"targetId",detail FROM "AuditLog" WHERE "actorId"=$1 ORDER BY "createdAt"`, [moderator.id])).rows;
    assert.deepEqual(log.map((l) => l.action), ["admin.dating.report.reviewed", "admin.dating.member.suspended"]);
    assert.equal(log[1].detail, "Repeated fake photos");
    // Moderating did not create a dating profile for the staff member.
    await rejected(() => unifiedUser(moderator.req), 409);
  } finally {
    await app.close();
  }
});
test("the dating profile starts from the first name only, so the full account name is not shown to strangers", () => {
  assert.equal(firstName("Robin Jones"), "Robin");
  assert.equal(firstName("  Ana   María López "), "Ana");
  assert.equal(firstName("Prince"), "Prince");
  assert.equal(firstName(""), "");
  assert.equal(firstName(null), "");
});

