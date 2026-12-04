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
  `CREATE TABLE "User"(id text PRIMARY KEY,email text NOT NULL,name text NOT NULL,role text DEFAULT 'SUBSCRIBER',"emailVerifiedAt" timestamptz,"passwordHash" text NOT NULL,suspended boolean NOT NULL DEFAULT false);CREATE TABLE "Session"(id text PRIMARY KEY,"userId" text REFERENCES "User", "tokenHash" text UNIQUE,"expiresAt" timestamptz)`,
);
const { query, pool } = await import("../src/server/db.ts");
const { hash, passwordHash } = await import("../src/server/security.ts");
const {
  unifiedUser,
  unifiedBootstrap,
  enrollUnified,
  linkUnified,
  sharedIdentity,
  sharedEligibleIds,
  sharedPasswordValid,
  closeUnifiedPool,
} = await import("../src/server/unified.ts");
await query(await readFile("migrations/001_initial.sql", "utf8"));
await query(await readFile("migrations/002_unified_identity.sql", "utf8"));
await query(await readFile("migrations/003_intentions_prompts_safety.sql", "utf8"));
const password = "ControlledIdentity!2026";
async function person(
  email = "social-" + randomUUID() + "@example.test",
  verified = true,
) {
  const id = randomUUID(),
    sid = randomUUID();
  await social.query(
    `INSERT INTO "User"(id,email,name,"emailVerifiedAt","passwordHash") VALUES($1,$2,'Social person',$3,$4)`,
    [id, email, verified ? new Date() : null, await bcrypt.hash(password, 4)],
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
test("equal email never auto-links and legacy account requires its own verified credentials", async () => {
  const email = "collision-" + stamp + "@example.test",
    old = await legacy(email),
    p = await person(email);
  assert.equal((await unifiedBootstrap(p.req)).enrollmentRequired, true);
  await rejected(() => linkUnified(p.req, email, "WrongPassword"), 401);
  assert.equal(
    (await query("SELECT count(*) n FROM identity_links")).rows[0].n,
    "0",
  );
  await query(
    "INSERT INTO user_sessions VALUES($1,$2,now()+interval '1 day',now())",
    [hash("old-session"), old],
  );
  const result = await linkUnified(p.req, email, password);
  assert.equal(result.id, old);
  assert.equal((await unifiedUser(p.req)).email, email);
  assert.equal(
    (await query("SELECT 1 FROM user_sessions WHERE user_id=$1", [old]))
      .rowCount,
    0,
  );
  assert.equal(
    (
      await query(
        "SELECT legacy_linked FROM identity_links WHERE fo_user_id=$1",
        [p.id],
      )
    ).rows[0].legacy_linked,
    true,
  );
  const other = await person();
  await rejected(() => linkUnified(other.req, email, password), 409);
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
    "Social person",
  );
  assert.ok(u.email_verified);
  assert.equal(u.role, "user");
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
  assert.equal(u.role, "admin");
  await social.query(
    `UPDATE "User" SET "emailVerifiedAt"=NULL,role='SUBSCRIBER' WHERE id=$1`,
    [p.id],
  );
  u = await unifiedUser(p.req);
  assert.equal(u.email_verified, false);
  assert.equal(u.role, "user");
  assert.equal(await sharedPasswordValid(p.req, password), true);
  assert.equal(await sharedPasswordValid(p.req, "wrong"), false);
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
    assert.equal(r.statusCode, 409);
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
