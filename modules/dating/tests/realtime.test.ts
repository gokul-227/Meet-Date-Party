// F095: live chat events reach a user's sockets on another app process through one Redis, the receiving process
// re-checks the session before it sends anything, and without Redis each process still serves its own sockets.
// Uses TEST_REDIS_URL, else starts a throwaway redis-server if one is installed, else skips.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import pg from "pg";
import WebSocket from "ws";
import { hash, passwordHash } from "../src/server/security.ts";
import { redisCommand } from "../../../src/lib/jobs/queue.ts";
import { REALTIME_CHANNEL } from "../src/server/realtime.ts";

const freePort = () =>
  new Promise<number>((resolve) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => resolve(port));
    });
  });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let redisUrl = process.env.TEST_REDIS_URL || "";
let redis: ChildProcess | null = null;
if (!redisUrl && spawnSync("redis-server", ["--version"]).status === 0) {
  const port = await freePort();
  redis = spawn("redis-server", ["--port", String(port), "--bind", "127.0.0.1", "--save", "", "--appendonly", "no"], { stdio: "ignore" });
  redisUrl = `redis://127.0.0.1:${port}`;
  process.env.REDIS_URL = redisUrl;
  for (let i = 0; i < 50; i++) {
    if (await redisCommand(["PING"], 500).then(() => true, () => false)) break;
    await sleep(100);
  }
}

if (!redisUrl) {
  test("live events across app processes (needs Redis: set TEST_REDIS_URL or install redis-server)", { skip: true }, () => {});
} else {
  process.env.REDIS_URL = redisUrl;
  const baseUrl = process.env.DATABASE_URL || "postgres://pairly:pairly_local@127.0.0.1:55439/pairly";
  const schema = "test_" + randomUUID().replaceAll("-", "");
  const adminPool = new pg.Pool({ connectionString: baseUrl });
  await adminPool.query(`CREATE SCHEMA ${schema}`);
  const scoped = new URL(baseUrl);
  scoped.searchParams.set("options", `-c search_path=${schema},public`);
  process.env.DATABASE_URL = scoped.toString();
  const { pool, query } = await import("../src/server/db.ts");
  const { buildApp } = await import("../src/server/app.ts");
  for (const f of ["001_initial", "002_unified_identity", "003_intentions_prompts_safety", "004_account_deletion", "005_shared_blocks", "006_age_gate_locks", "008_plan_catalogue", "009_held_first_messages"])
    await query(await readFile(`migrations/${f}.sql`, "utf8"));

  // Two app processes on one Redis, as with two app containers behind one tunnel.
  const one = await buildApp();
  const two = await buildApp();
  const origin = process.env.APP_ORIGIN || "http://127.0.0.1:5179";
  const opened: WebSocket[] = [];
  const signIn = async (id: string) => {
    const t = randomUUID() + randomUUID();
    await query("INSERT INTO user_sessions VALUES($1,$2,now()+interval '7 days',now())", [hash(t), id]);
    return "sid=" + t;
  };
  const person = async (name: string) => {
    const id = (
      await query("INSERT INTO users(email,password_hash,dob,email_verified) VALUES($1,$2,'1995-06-15',true) RETURNING id", [
        `${schema}-${name}@example.test`,
        passwordHash(randomUUID()),
      ])
    ).rows[0].id as string;
    await query("INSERT INTO profiles(user_id) VALUES($1)", [id]);
    await query("INSERT INTO discovery_preferences(user_id) VALUES($1)", [id]);
    return { id, cookie: await signIn(id) };
  };
  const socket = async (base: string, cookie: string) => {
    const ws = new WebSocket(base.replace("http", "ws") + "/api/v1/ws", { headers: { origin, cookie } });
    opened.push(ws);
    await new Promise<void>((resolve, reject) => {
      ws.once("message", (raw) => (JSON.parse(raw.toString()).type === "connected" ? resolve() : reject(Error(raw.toString()))));
      ws.once("error", reject);
    });
    return ws;
  };
  const next = (ws: WebSocket, type: string, ms = 3000) =>
    new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => {
        ws.off("message", listen);
        reject(Error("Missing live event " + type));
      }, ms);
      function listen(raw: WebSocket.RawData) {
        const d = JSON.parse(raw.toString());
        if (d.type === type) {
          clearTimeout(timer);
          ws.off("message", listen);
          resolve(d);
        }
      }
      ws.on("message", listen);
    });
  const none = (ws: WebSocket, ms = 600) =>
    new Promise<void>((resolve, reject) => {
      const listen = (raw: WebSocket.RawData) => reject(Error("Unexpected live event " + raw.toString()));
      ws.on("message", listen);
      setTimeout(() => {
        ws.off("message", listen);
        resolve();
      }, ms);
    });
  const closed = (ws: WebSocket) =>
    new Promise<number>((resolve, reject) => {
      if (ws.readyState === WebSocket.CLOSED) return resolve(0);
      const timer = setTimeout(() => reject(Error("Socket stayed open")), 3000);
      ws.once("close", (code) => {
        clearTimeout(timer);
        resolve(code);
      });
    });
  const send = (cid: string, cookie: string, body: string) =>
    one.inject({
      method: "POST",
      url: `/api/v1/conversations/${cid}/messages`,
      payload: { body, clientId: randomUUID() },
      headers: { origin, cookie },
    });

  try {
    const baseOne = await one.listen({ port: 0, host: "127.0.0.1" });
    const baseTwo = await two.listen({ port: 0, host: "127.0.0.1" });
    // Both processes subscribed (each app holds one subscriber connection on the channel).
    for (let i = 0; i < 50; i++) {
      const r = await redisCommand(["PUBSUB", "NUMSUB", REALTIME_CHANNEL]);
      if (Array.isArray(r) && Number(r[1]) >= 2) break;
      await sleep(100);
    }
    const a = await person("a"),
      b = await person("b");
    const [lo, hi] = [a.id, b.id].sort();
    const matchId = (await query("INSERT INTO matches(user_a,user_b) VALUES($1,$2) RETURNING id", [lo, hi])).rows[0].id;
    const cid = (await query("INSERT INTO conversations(match_id) VALUES($1) RETURNING id", [matchId])).rows[0].id as string;

    await test("a message sent through one process reaches the other person's socket on the other process", async () => {
      const wa = await socket(baseOne, a.cookie);
      const wb = await socket(baseTwo, b.cookie);
      const typing = next(wb, "typing");
      wa.send(JSON.stringify({ type: "typing", conversationId: cid }));
      assert.equal((await typing).conversationId, cid);
      const got = next(wb, "message");
      const mine = next(wa, "message");
      const r = await send(cid, a.cookie, "A synthetic hello");
      assert.equal(r.statusCode, 201, r.body);
      assert.equal((await got).conversationId, cid);
      await mine;
      wa.close();
      wb.close();
    });

    await test("the receiving process checks the session itself: a published event never reaches a revoked socket", async () => {
      const cookie = await signIn(b.id);
      const wb = await socket(baseTwo, cookie);
      // Revoked in the shared database only; process two was not told.
      await query("DELETE FROM user_sessions WHERE token_hash=$1", [hash(cookie.slice(4))]);
      const silent = none(wb);
      const shut = closed(wb);
      const r = await send(cid, a.cookie, "Another synthetic hello");
      assert.equal(r.statusCode, 201, r.body);
      assert.equal(await shut, 1008);
      await silent;
    });

    await test("signing out through one process closes that person's sockets on the other", async () => {
      const cookie = await signIn(b.id);
      const wb = await socket(baseTwo, cookie);
      const shut = closed(wb);
      const r = await one.inject({ method: "POST", url: "/api/v1/auth/logout", payload: {}, headers: { origin, cookie } });
      assert.equal(r.statusCode, 200, r.body);
      assert.equal(await shut, 1008);
    });

    await test("without Redis a process still delivers to its own sockets", async () => {
      process.env.REDIS_URL = `redis://127.0.0.1:${await freePort()}`; // nothing listens there
      const alone = await buildApp();
      try {
        const base = await alone.listen({ port: 0, host: "127.0.0.1" });
        const wb = await socket(base, b.cookie);
        const got = next(wb, "message");
        const r = await alone.inject({
          method: "POST",
          url: `/api/v1/conversations/${cid}/messages`,
          payload: { body: "Hello without Redis", clientId: randomUUID() },
          headers: { origin, cookie: a.cookie },
        });
        assert.equal(r.statusCode, 201, r.body);
        assert.equal((await got).conversationId, cid);
        wb.close();
      } finally {
        await alone.close();
        process.env.REDIS_URL = redisUrl;
      }
    });
  } finally {
    for (const ws of opened) ws.terminate();
    await one.close();
    await two.close();
    await pool.end();
    await adminPool.query(`DROP SCHEMA ${schema} CASCADE`);
    await adminPool.end();
    redis?.kill();
  }
}
