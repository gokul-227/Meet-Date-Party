import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import pg from "pg";
import sharp from "sharp";
import WebSocket from "ws";
import Stripe from "stripe";

import { PhotoModerationProvider } from "../src/server/moderation.ts";
import {
  intentRank,
  rankByIntent,
  promptsSchema,
  canSendMessage,
  matchState,
  canExtend,
  coarseDistance,
} from "../src/server/features.ts";
import {
  hash,
  passwordHash,
  passwordValid,
  age,
  distance,
} from "../src/server/security.ts";

// A disposable schema in the local development database keeps test accounts
// separate from seed accounts and any browser suite running at the same time.
const baseUrl =
  process.env.DATABASE_URL ||
  "postgres://pairly:pairly_local@127.0.0.1:55439/pairly";
const schema = "test_" + randomUUID().replaceAll("-", "");
const adminPool = new pg.Pool({ connectionString: baseUrl });
await adminPool.query(`CREATE SCHEMA ${schema}`);
const scoped = new URL(baseUrl);
scoped.searchParams.set("options", `-c search_path=${schema},public`);
process.env.DATABASE_URL = scoped.toString();
const { pool, query } = await import("../src/server/db.ts");
const { buildApp } = await import("../src/server/app.ts");
await query(await readFile("migrations/001_initial.sql", "utf8"));
await query(await readFile("migrations/002_unified_identity.sql", "utf8")); // identity_links: account purge clears it
await query(await readFile("migrations/003_intentions_prompts_safety.sql", "utf8"));
await query(await readFile("migrations/004_account_deletion.sql", "utf8"));
await query(await readFile("migrations/005_shared_blocks.sql", "utf8"));
await query(await readFile("migrations/006_age_gate_locks.sql", "utf8"));
await query(await readFile("migrations/008_plan_catalogue.sql", "utf8"));
await query(await readFile("migrations/009_held_first_messages.sql", "utf8"));
await query(await readFile("migrations/010_photo_checks.sql", "utf8"));
const app = await buildApp();
const sockets: WebSocket[] = [];
const origin = "http://127.0.0.1:5179";
type Client = { email: string; id: string; cookie: string; photo: string };
const clients: Client[] = [];
const password = "Synthetic-Password-472!";
const req = (
  method: any,
  url: string,
  payload?: unknown,
  cookie = "",
  extra: Record<string, string> = {},
) =>
  app.inject({
    method,
    url: "/api/v1" + url,
    payload: payload as any,
    headers: { origin, ...(cookie ? { cookie } : {}), ...extra },
  });
// Accounts are passwordless (the shared Meet-Date-Party identity in production); tests create a verified
// dating user and a session row directly.
async function signIn(id: string) {
  const t = randomUUID() + randomUUID();
  await query(
    "INSERT INTO user_sessions VALUES($1,$2,now()+interval '7 days',now())",
    [hash(t), id],
  );
  return "sid=" + t;
}
async function create(name: string) {
  const email = `${schema}-${name}@example.test`;
  const id = (
    await query(
      "INSERT INTO users(email,password_hash,dob,email_verified) VALUES($1,$2,'1995-06-15',true) RETURNING id",
      [email, passwordHash(randomUUID())],
    )
  ).rows[0].id as string;
  await query("INSERT INTO profiles(user_id) VALUES($1)", [id]);
  await query("INSERT INTO discovery_preferences(user_id) VALUES($1)", [id]);
  const client = { email, id, cookie: await signIn(id), photo: "" };
  clients.push(client);
  return client;
}
async function photo(c: Client, approveFixture = true) {
  const image = await sharp({
    create: { width: 64, height: 64, channels: 3, background: "#c76a86" },
  })
    .png()
    .toBuffer();
  const boundary = "test-boundary-" + randomUUID();
  const payload = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="photo"; filename="synthetic.png"\r\nContent-Type: image/png\r\n\r\n`,
    ),
    image,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  const r = await req("POST", "/profile/photos", payload, c.cookie, {
    "content-type": "multipart/form-data; boundary=" + boundary,
  });
  assert.equal(r.statusCode, 201, r.body);
  c.photo = r.json().id;
  assert.equal(r.json().moderation_status, "pending");
  if (approveFixture)
    await query("UPDATE profile_photos SET moderation_status='approved' WHERE id=$1", [c.photo]);
}
async function complete(c: Client, name: string) {
  await photo(c);
  const r = await req(
    "PATCH",
    "/profile/me",
    {
      name,
      bio: "Synthetic profile for controlled integration tests.",
      gender: "nonbinary",
      city: "Berlin",
      latitude: 52.52,
      longitude: 13.405,
      location_consent: true,
      interests: ["Art", "Coffee"],
      complete: true,
      onboarding_step: 13,
    },
    c.cookie,
  );
  assert.equal(r.statusCode, 200, r.body);
}
async function openSocket(c: Client, base: string) {
  const ws = new WebSocket(base.replace("http", "ws") + "/api/v1/ws", {
    headers: { origin, cookie: c.cookie },
  });
  sockets.push(ws);
  await new Promise<void>((resolve, reject) => {
    ws.once("message", (raw) => {
      assert.equal(JSON.parse(raw.toString()).type, "connected");
      resolve();
    });
    ws.once("error", reject);
  });
  return ws;
}
const event = (ws: WebSocket, type: string) =>
  new Promise<any>((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off("message", listen);
      reject(Error("Missing realtime event " + type));
    }, 3000);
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

try {
  await test("password and eligibility primitives reject invalid data", () => {
    const hashed = passwordHash(password);
    assert.notEqual(hashed, password);
    assert.ok(passwordValid(password, hashed));
    assert.ok(!passwordValid("wrong", hashed));
    assert.ok(!passwordValid(password, ""));
    assert.equal(age("2020-01-01") < 18, true);
    assert.equal(distance(52.52, 13.405, 52.52, 13.405), 0);
    assert.ok(distance(52.52, 13.405, 48.85, 2.35) > 800);
  });
  await test("standalone password routes are gone and CSRF origin is enforced", async () => {
    for (const url of ["/auth/register", "/auth/login", "/auth/forgot-password", "/auth/reset-password", "/auth/verify-email"])
      assert.equal((await req("POST", url, { email: "a@example.test", password })).statusCode, 404, url);
    assert.equal(
      (await req("POST", "/auth/logout", {}, "", { origin: "https://untrusted.example" })).statusCode,
      403,
    );
    assert.equal((await req("GET", "/profile/me")).statusCode, 401);
  });
  const a = await create("alpha"),
    b = await create("beta"),
    c = await create("gamma"),
    d = await create("delta");
  await test("unverified and incomplete profiles cannot enter discovery", async () => {
    assert.deepEqual(
      (await req("GET", "/discovery", undefined, a.cookie)).json().items,
      [],
    );
    const failed = await req(
      "PATCH",
      "/profile/me",
      { complete: true },
      a.cookie,
    );
    assert.equal(failed.statusCode, 400);
  });
  await complete(a, "Alpha");
  await complete(b, "Beta");
  await complete(c, "Gamma");
  await complete(d, "Delta");
  await test("media uploads are decoded, private and cannot be deleted by other accounts", async () => {
    assert.equal((await req("GET", "/media/" + a.photo)).statusCode, 401);
    const r = await req("GET", "/media/" + a.photo, undefined, b.cookie);
    assert.equal(r.statusCode, 200);
    assert.match(r.headers["content-type"] as string, /image\/webp/);
    // A photo row whose file is gone answers "unavailable", not a server error.
    const { storage_key } = (await query("SELECT storage_key FROM profile_photos WHERE id=$1", [a.photo])).rows[0];
    const bytes = await readFile(".data/media/" + storage_key);
    await unlink(".data/media/" + storage_key);
    try {
      assert.equal((await req("GET", "/media/" + a.photo, undefined, a.cookie)).statusCode, 404);
    } finally {
      await writeFile(".data/media/" + storage_key, bytes);
    }
    assert.equal(
      (await req("DELETE", "/profile/photos/" + a.photo, undefined, b.cookie))
        .statusCode,
      404,
    );
    assert.equal(
      (
        await req(
          "PATCH",
          "/profile/photos/order",
          { ids: [a.photo, a.photo] },
          a.cookie,
        )
      ).statusCode,
      400,
    );
    assert.equal(
      (
        await req(
          "PATCH",
          "/profile/me",
          { verified: true, role: "admin" },
          a.cookie,
        )
      ).statusCode,
      400,
    );
  });
  await test("discovery applies reciprocal age, gender, distance, consent and visibility filters", async () => {
    let items = (await req("GET", "/discovery", undefined, a.cookie)).json()
      .items;
    assert.ok(items.some((p: any) => p.id === b.id));
    assert.ok(!("latitude" in items[0]));
    await req(
      "PATCH",
      "/profile/preferences",
      { min_age: 18, max_age: 20, distance_km: 100, genders: ["nonbinary"] },
      b.cookie,
    );
    items = (await req("GET", "/discovery", undefined, a.cookie)).json().items;
    assert.ok(!items.some((p: any) => p.id === b.id));
    await req(
      "PATCH",
      "/profile/preferences",
      { min_age: 18, max_age: 60, distance_km: 100, genders: ["nonbinary"] },
      b.cookie,
    );
    await req("PATCH", "/profile/me", { latitude: 0, longitude: 0 }, b.cookie);
    assert.ok(
      !(await req("GET", "/discovery", undefined, a.cookie))
        .json()
        .items.some((p: any) => p.id === b.id),
    );
    await req(
      "PATCH",
      "/profile/me",
      { latitude: 52.52, longitude: 13.405 },
      b.cookie,
    );
    await req("PATCH", "/profile/me", { visible: false }, b.cookie);
    assert.ok(
      !(await req("GET", "/discovery", undefined, a.cookie))
        .json()
        .items.some((p: any) => p.id === b.id),
    );
    await req("PATCH", "/profile/me", { visible: true }, b.cookie);
  });
  let conversationId = "",
    matchId = "";
  await test("concurrent reciprocal likes create exactly one persisted match and conversation", async () => {
    const rs = await Promise.all([
      req("POST", "/discovery/" + b.id + "/like", {}, a.cookie),
      req("POST", "/discovery/" + a.id + "/like", {}, b.cookie),
    ]);
    for (const r of rs) assert.equal(r.statusCode, 200, r.body);
    assert.equal(rs.filter((r) => r.json().matched).length, 1);
    const m = (await req("GET", "/matches", undefined, a.cookie)).json()
      .items[0];
    conversationId = m.conversation_id;
    matchId = m.id;
    assert.equal(
      (await query("SELECT count(*)::int n FROM matches")).rows[0].n,
      1,
    );
    assert.equal(
      (await query("SELECT count(*)::int n FROM conversations")).rows[0].n,
      1,
    );
    assert.ok(
      (await req("POST", "/discovery/" + b.id + "/like", {}, a.cookie))
        .statusCode >= 400,
    );
    assert.ok(
      !(await req("GET", "/discovery", undefined, a.cookie))
        .json()
        .items.some((p: any) => p.id === b.id),
    );
    assert.equal(
      (await req("POST", "/conversations", { matchId }, a.cookie)).json().id,
      conversationId,
    );
  });
  await test("messaging enforces membership, validation, idempotency and realtime receipts", async () => {
    assert.equal(
      (
        await req(
          "GET",
          "/conversations/" + conversationId + "/messages",
          undefined,
          c.cookie,
        )
      ).statusCode,
      404,
    );
    assert.equal(
      (
        await req(
          "POST",
          "/conversations/" + conversationId + "/messages",
          { body: "Intrusion", clientId: randomUUID() },
          c.cookie,
        )
      ).statusCode,
      404,
    );
    assert.equal(
      (
        await req(
          "POST",
          "/conversations/" + conversationId + "/messages",
          { body: " ", clientId: randomUUID() },
          a.cookie,
        )
      ).statusCode,
      400,
    );
    const base = await app.listen({ port: 0, host: "127.0.0.1" });
    const wa = await openSocket(a, base),
      wb = await openSocket(b, base);
    const typing = event(wb, "typing");
    wa.send(JSON.stringify({ type: "typing", conversationId }));
    assert.equal((await typing).conversationId, conversationId);
    const received = event(wb, "message");
    const clientId = randomUUID();
    let r = await req(
      "POST",
      "/conversations/" + conversationId + "/messages",
      { body: "A synthetic hello", clientId },
      a.cookie,
    );
    assert.equal(r.statusCode, 201, r.body);
    await received;
    r = await req(
      "POST",
      "/conversations/" + conversationId + "/messages",
      { body: "A synthetic hello", clientId },
      a.cookie,
    );
    assert.equal(r.statusCode, 201);
    assert.equal(
      (await query("SELECT count(*)::int n FROM messages")).rows[0].n,
      1,
    );
    assert.equal(
      (await req("GET", "/matches", undefined, b.cookie)).json().items[0]
        .unread,
      1,
    );
    assert.equal(
      (
        await req(
          "POST",
          "/conversations/" + conversationId + "/delivered",
          {},
          b.cookie,
        )
      ).statusCode,
      200,
    );
    assert.equal(
      (
        await req(
          "POST",
          "/conversations/" + conversationId + "/read",
          {},
          b.cookie,
        )
      ).statusCode,
      200,
    );
    const messages = (
      await req(
        "GET",
        "/conversations/" + conversationId + "/messages",
        undefined,
        a.cookie,
      )
    ).json().items;
    assert.ok(messages[0].delivered_at);
    assert.ok(messages[0].read_at);
    assert.equal(
      (await req("GET", "/matches", undefined, b.cookie)).json().items[0]
        .unread,
      0,
    );
  });
  await test("premium gates are authoritative and missing sandbox billing cannot grant a plan", async () => {
    assert.equal(
      (await req("GET", "/likes/received", undefined, b.cookie)).json().gated,
      undefined,
    );
    // Launch default: paid limits are off, so everyone may send enhanced interest.
    const before = process.env.PLAN_LIMITS_ENFORCED;
    delete process.env.PLAN_LIMITS_ENFORCED;
    assert.equal(
      (await req("GET", "/profile/me", undefined, a.cookie)).json().can_interest,
      true,
    );
    process.env.PLAN_LIMITS_ENFORCED = "true";
    try {
      assert.equal(
        (await req("GET", "/profile/me", undefined, a.cookie)).json()
          .can_interest,
        false,
      );
      assert.equal(
        (await req("POST", "/discovery/" + c.id + "/interest", {}, a.cookie))
          .statusCode,
        403,
      );
      assert.equal((await req("GET", "/subscriptions", undefined, a.cookie)).json().limitsOn, true);
    } finally {
      if (before === undefined) delete process.env.PLAN_LIMITS_ENFORCED;
      else process.env.PLAN_LIMITS_ENFORCED = before;
    }
    assert.equal(
      (
        await req(
          "POST",
          "/subscriptions/checkout",
          { plan: "premium" },
          a.cookie,
        )
      ).statusCode,
      503,
    );
    assert.equal(
      (await req("GET", "/subscriptions", undefined, a.cookie)).json().plan,
      "free",
    );
    // During launch the membership page may say that everything is included.
    assert.equal((await req("GET", "/subscriptions", undefined, a.cookie)).json().limitsOn, false);
    assert.equal(
      (await req("POST", "/webhooks/billing", {}, a.cookie)).statusCode,
      503,
    );
  });
  await test("passes persist and exclude profiles", async () => {
    assert.equal(
      (await req("POST", "/discovery/" + d.id + "/pass", {}, a.cookie))
        .statusCode,
      200,
    );
    assert.ok(
      !(await req("GET", "/discovery", undefined, a.cookie))
        .json()
        .items.some((p: any) => p.id === d.id),
    );
    assert.equal(
      (await req("POST", "/discovery/" + d.id + "/like", {}, a.cookie))
        .statusCode,
      409,
    );
  });
  await test("rewind restores the most recent pass only once", async () => {
    const r = await req("POST", "/discovery/rewind", {}, a.cookie);
    assert.equal(r.statusCode, 200);
    assert.equal(r.json().rewound, d.id);
    assert.equal(r.json().profile?.id, d.id);
    assert.equal(
      (await req("POST", "/discovery/rewind", {}, a.cookie)).statusCode,
      404,
    );
    assert.equal(
      (await req("POST", "/discovery/" + d.id + "/pass", {}, a.cookie))
        .statusCode,
      200,
    );
  });
  await test("blocking ends communication, hides media and creates audit evidence", async () => {
    assert.equal(
      (await req("POST", "/users/" + b.id + "/block", {}, a.cookie)).statusCode,
      200,
    );
    {
      // The ended chat reads as closed and empty: nothing from it is returned.
      const closed = await req("GET", "/conversations/" + conversationId + "/messages", undefined, b.cookie);
      assert.deepEqual([closed.statusCode, closed.json().items, closed.json().ended], [200, [], true]);
    }
    assert.equal(
      (
        await req(
          "POST",
          "/conversations/" + conversationId + "/messages",
          { body: "Blocked message", clientId: randomUUID() },
          b.cookie,
        )
      ).statusCode,
      404,
    );
    assert.equal(
      (await req("GET", "/media/" + a.photo, undefined, b.cookie)).statusCode,
      404,
    );
    assert.equal(
      (await query("SELECT status FROM matches WHERE id=$1", [matchId])).rows[0]
        .status,
      "blocked",
    );
    assert.equal(
      (await req("GET", "/blocks", undefined, a.cookie)).json().items[0].id,
      b.id,
    );
    assert.equal(
      (await req("DELETE", "/users/" + b.id + "/block", undefined, a.cookie))
        .statusCode,
      200,
    );
    assert.equal(
      (await req("GET", "/matches", undefined, a.cookie)).json().items.length,
      0,
      "unblocking must not restore a match",
    );
  });
  await test("reports require details and admin moderation is role protected and audited", async () => {
    assert.equal(
      (
        await req(
          "POST",
          "/users/" + c.id + "/report",
          { reason: "x" },
          a.cookie,
        )
      ).statusCode,
      400,
    );
    assert.equal(
      (
        await req(
          "POST",
          "/users/" + c.id + "/report",
          { reason: "Synthetic moderation concern" },
          a.cookie,
        )
      ).statusCode,
      201,
    );
    assert.equal(
      (await req("GET", "/admin/overview", undefined, a.cookie)).statusCode,
      403,
    );
    assert.equal(
      (
        await req(
          "POST",
          "/admin/users/" + c.id + "/status",
          { status: "suspended", reason: "Synthetic reason" },
          a.cookie,
        )
      ).statusCode,
      403,
    );
    await query("UPDATE users SET role='admin' WHERE id=$1", [d.id]);
    assert.equal(
      (
        await req(
          "POST",
          "/admin/users/" + c.id + "/status",
          { status: "suspended", reason: "Controlled moderation test" },
          d.cookie,
        )
      ).statusCode,
      200,
    );
    assert.equal(
      (await req("GET", "/profile/me", undefined, c.cookie)).statusCode,
      401,
    );
    assert.equal(
      (
        await req(
          "POST",
          "/admin/users/" + c.id + "/status",
          { status: "active", reason: "Controlled restoration test" },
          d.cookie,
        )
      ).statusCode,
      200,
    );
    const overview = (
      await req("GET", "/admin/overview", undefined, d.cookie)
    ).json();
    assert.equal(overview.reports.length, 1);
    assert.ok(
      overview.audit.some((a: any) => a.action === "moderation.suspended"),
    );
    assert.equal(
      (
        await req(
          "PATCH",
          "/admin/reports/" + overview.reports[0].id,
          { status: "reviewed" },
          d.cookie,
        )
      ).statusCode,
      200,
    );
  });
  await test("notifications honor preferences and read ownership", async () => {
    const notes = (
      await req("GET", "/notifications", undefined, b.cookie)
    ).json().items;
    assert.ok(notes.length >= 3);
    const note = notes[0];
    await req("PATCH", "/notifications/" + note.id + "/read", {}, a.cookie);
    assert.equal(
      (await query("SELECT read_at FROM notifications WHERE id=$1", [note.id]))
        .rows[0].read_at,
      null,
    );
    await req("PATCH", "/notifications/" + note.id + "/read", {}, b.cookie);
    assert.ok(
      (await query("SELECT read_at FROM notifications WHERE id=$1", [note.id]))
        .rows[0].read_at,
    );
  });
  await test("revoking consent clears coordinates and incomplete profile cannot stay discoverable", async () => {
    assert.equal(
      (await req("PATCH", "/profile/me", { location_consent: false }, b.cookie))
        .statusCode,
      200,
    );
    const p = (await req("GET", "/profile/me", undefined, b.cookie)).json();
    assert.equal(p.latitude, null);
    assert.equal(p.longitude, null);
    assert.equal(p.complete, false);
    await req(
      "PATCH",
      "/profile/me",
      { latitude: 10, longitude: 20 },
      b.cookie,
    );
    assert.equal(
      (await req("GET", "/profile/me", undefined, b.cookie)).json().latitude,
      null,
    );
  });
  await test("refresh rotates the session and invalidates the old cookie", async () => {
    const previous = d.cookie;
    const r = await req("POST", "/auth/refresh", {}, previous);
    assert.equal(r.statusCode, 200, r.body);
    d.cookie = r.headers["set-cookie"]!.toString().split(";")[0];
    assert.equal(
      (await req("GET", "/profile/me", undefined, previous)).statusCode,
      401,
    );
    assert.equal(
      (await req("GET", "/profile/me", undefined, d.cookie)).statusCode,
      200,
    );
  });
  await test("upload cap holds under concurrent uploads and deleting the last photo invalidates completion", async () => {
    const client = await create("upload");
    await complete(client, "Upload");
    for (let i = 0; i < 7; i++) await photo(client);
    const png = await sharp({
      create: { width: 16, height: 16, channels: 3, background: "#fff" },
    })
      .png()
      .toBuffer();
    async function upload() {
      const boundary = "race-" + randomUUID();
      return req(
        "POST",
        "/profile/photos",
        Buffer.concat([
          Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="photo"; filename="image.png"\r\nContent-Type: image/png\r\n\r\n`,
          ),
          png,
          Buffer.from(`\r\n--${boundary}--\r\n`),
        ]),
        client.cookie,
        { "content-type": "multipart/form-data; boundary=" + boundary },
      );
    }
    const rs = await Promise.all([upload(), upload(), upload()]);
    assert.equal(rs.filter((r) => r.statusCode === 201).length, 1);
    assert.equal(
      (
        await query(
          "SELECT count(*)::int n FROM profile_photos WHERE user_id=$1",
          [client.id],
        )
      ).rows[0].n,
      9,
    );
    const photos = (
      await req("GET", "/profile/me", undefined, client.cookie)
    ).json().photos;
    for (const p of photos)
      assert.equal(
        (
          await req(
            "DELETE",
            "/profile/photos/" + p.id,
            undefined,
            client.cookie,
          )
        ).statusCode,
        200,
      );
    assert.equal(
      (await req("GET", "/profile/me", undefined, client.cookie)).json()
        .complete,
      false,
    );
  });
  await test("unmatching persists history and prevents a later rematch", async () => {
    const peer = await create("unmatch");
    await complete(peer, "Unmatch");
    c.cookie = await signIn(c.id);
    await req("POST", "/discovery/" + peer.id + "/like", {}, c.cookie);
    const matched = await req(
      "POST",
      "/discovery/" + c.id + "/like",
      {},
      peer.cookie,
    );
    assert.equal(matched.json().matched, true, matched.body);
    const match = matched.json();
    assert.equal(
      (await req("DELETE", "/matches/" + match.matchId, undefined, c.cookie))
        .statusCode,
      200,
    );
    {
      // The ended chat reads as closed and empty: nothing from it is returned.
      const closed = await req("GET", "/conversations/" + match.conversationId + "/messages", undefined, peer.cookie);
      assert.deepEqual([closed.statusCode, closed.json().items, closed.json().ended], [200, [], true]);
    }
    assert.equal(
      (await query("SELECT status FROM matches WHERE id=$1", [match.matchId]))
        .rows[0].status,
      "unmatched",
    );
    assert.ok(
      (await req("POST", "/discovery/" + c.id + "/like", {}, peer.cookie))
        .statusCode >= 400,
    );
    // Either side can still find and report the other from Matches for 30 days after the unmatch.
    const ended = async (cookie: string) =>
      (await req("GET", "/matches/ended", undefined, cookie)).json();
    let list = await ended(peer.cookie);
    assert.equal(list.report_days, 30);
    const row = list.items.find((m: any) => m.id === match.matchId);
    assert.equal(row.peer_id, c.id);
    assert.equal(row.ended, "unmatched");
    assert.equal(row.reported, false);
    assert.equal(row.photos, undefined);
    assert.ok(new Date(row.report_until).getTime() - new Date(row.ended_at).getTime() === 30 * 86400000);
    assert.ok((await ended(c.cookie)).items.some((m: any) => m.id === match.matchId && m.peer_id === peer.id));
    assert.equal(
      (await req("POST", "/users/" + c.id + "/report", { reason: "Rude messages before unmatching", category: "harassment" }, peer.cookie)).statusCode,
      201,
    );
    list = await ended(peer.cookie);
    assert.equal(list.items.find((m: any) => m.id === match.matchId).reported, true);
    await query("UPDATE matches SET ended_at=now()-interval '31 days' WHERE id=$1", [match.matchId]);
    assert.equal((await ended(peer.cookie)).items.some((m: any) => m.id === match.matchId), false);
  });
  await test("first messages with blocked words are warned first, then held until staff decide", async () => {
    const x = await create("filter-x"),
      y = await create("filter-y"),
      mod = await create("filter-mod");
    await complete(x, "Filter X");
    await complete(y, "Filter Y");
    await req("POST", "/discovery/" + y.id + "/like", {}, x.cookie);
    const { conversationId: cid } = (await req("POST", "/discovery/" + x.id + "/like", {}, y.cookie)).json();
    const send = (who: Client, text: string, extra: object = {}, clientId = randomUUID()) =>
      req("POST", `/conversations/${cid}/messages`, { body: text, clientId, ...extra }, who.cookie);
    const delivered = async () =>
      (await query("SELECT sender_id,body FROM messages WHERE conversation_id=$1 ORDER BY created_at", [cid])).rows;
    // 1. Warn: nothing is stored or delivered.
    const warned = await send(x, "Hi! Can you send money with Cash App?");
    assert.equal(warned.statusCode, 422);
    assert.match(warned.json().error, /edit your first message/);
    assert.equal((await query("SELECT count(*)::int n FROM held_messages")).rows[0].n, 0);
    // 2. Sent anyway: held, not delivered, no notification for the other person.
    const heldId = randomUUID();
    const held = await send(x, "Hi! Can you send money with Cash App?", { sendForReview: true }, heldId);
    assert.equal(held.statusCode, 202, held.body);
    assert.equal(held.json().held, true);
    assert.equal((await send(x, "Hi! Can you send money with Cash App?", { sendForReview: true }, heldId)).statusCode, 202);
    assert.deepEqual(await delivered(), []);
    assert.equal((await req("GET", `/conversations/${cid}/messages`, undefined, y.cookie)).json().items.length, 0);
    assert.equal((await query("SELECT count(*)::int n FROM notifications WHERE user_id=$1 AND kind='message'", [y.id])).rows[0].n, 0);
    // A clean opener from the other person goes straight through; their later messages are not filtered.
    assert.equal((await send(y, "Hello there, nice to match!")).statusCode, 201);
    assert.equal((await send(y, "I collect old bitcoin stickers")).statusCode, 201);
    // 3. Staff see the held message and release it: it is delivered.
    assert.equal((await req("PATCH", "/admin/held-messages/" + randomUUID(), { status: "released" }, x.cookie)).statusCode, 403);
    await query("UPDATE users SET role='admin' WHERE id=$1", [mod.id]);
    const overview = (await req("GET", "/admin/overview", undefined, mod.cookie)).json();
    const row = overview.heldMessages.find((h: any) => h.sender_id === x.id);
    assert.deepEqual(row.terms, ["cash app", "send money"]);
    assert.equal(row.sender_name, "Filter X");
    const released = await req("PATCH", "/admin/held-messages/" + row.id, { status: "released" }, mod.cookie);
    assert.equal(released.statusCode, 200, released.body);
    assert.equal(released.json().delivered, true);
    assert.ok((await delivered()).some((m: any) => m.sender_id === x.id && /Cash App/.test(m.body)));
    assert.equal((await req("PATCH", "/admin/held-messages/" + row.id, { status: "released" }, mod.cookie)).statusCode, 404);
    assert.ok((await query("SELECT 1 FROM audit_events WHERE action='moderation.held_message.released' AND target_id=$1", [x.id])).rowCount);
    // 4. Discard: dropped without delivery.
    const z1 = await create("filter-z");
    await complete(z1, "Filter Z");
    await req("POST", "/discovery/" + z1.id + "/like", {}, x.cookie);
    const { conversationId: cid2 } = (await req("POST", "/discovery/" + x.id + "/like", {}, z1.cookie)).json();
    assert.equal((await req("POST", `/conversations/${cid2}/messages`, { body: "I can pay with a gift card", clientId: randomUUID(), sendForReview: true }, z1.cookie)).statusCode, 202);
    const second = (await req("GET", "/admin/overview", undefined, mod.cookie)).json().heldMessages.find((h: any) => h.sender_id === z1.id);
    const discarded = await req("PATCH", "/admin/held-messages/" + second.id, { status: "discarded" }, mod.cookie);
    assert.equal(discarded.json().delivered, false);
    assert.equal((await query("SELECT count(*)::int n FROM messages WHERE conversation_id=$1", [cid2])).rows[0].n, 0);
    assert.equal((await query("SELECT count(*)::int n FROM held_messages")).rows[0].n, 0);
  });
  await test("account deletion needs the DELETE confirmation and revokes access without exposing a deleted hash", async () => {
    const client = await create("delete");
    assert.equal(
      (
        await req(
          "DELETE",
          "/account",
          { confirmation: "delete" },
          client.cookie,
        )
      ).statusCode,
      400,
    );
    assert.equal(
      (
        await req(
          "DELETE",
          "/account",
          { confirmation: "DELETE" },
          client.cookie,
        )
      ).statusCode,
      200,
    );
    assert.equal(
      (await req("GET", "/profile/me", undefined, client.cookie)).statusCode,
      401,
    );
    // Owner decision: hidden at once, purged after the 30-day grace period.
    const pending = (
      await query(
        "SELECT u.status,u.deletion_scheduled_for,p.visible FROM users u JOIN profiles p ON p.user_id=u.id WHERE u.id=$1",
        [client.id],
      )
    ).rows[0];
    assert.equal(pending.status, "deleted");
    assert.equal(pending.visible, false);
    const days = (new Date(pending.deletion_scheduled_for).getTime() - Date.now()) / 86400000;
    assert.ok(days > 29.9 && days <= 30);
  });
  await test("deletion restore keeps a moderation suspension and only works in the grace period", async () => {
    const { requestDatingDeletion, restoreDatingAccount } = await import("../src/server/purge.ts");
    const a = await create("restore-a");
    await requestDatingDeletion(a.id);
    assert.equal(await restoreDatingAccount(a.id), true);
    assert.equal((await query("SELECT status FROM users WHERE id=$1", [a.id])).rows[0].status, "active");
    assert.equal(await restoreDatingAccount(a.id), false);
    const b = await create("restore-b");
    await requestDatingDeletion(b.id);
    await query("UPDATE users SET status='suspended' WHERE id=$1", [b.id]); // moderation during the grace period
    assert.equal(await restoreDatingAccount(b.id), true);
    assert.equal((await query("SELECT status FROM users WHERE id=$1", [b.id])).rows[0].status, "suspended");
    const c = await create("restore-c");
    await requestDatingDeletion(c.id);
    await query("UPDATE users SET deletion_scheduled_for=now()-interval '1 minute' WHERE id=$1", [c.id]);
    assert.equal(await restoreDatingAccount(c.id), false);
  });
  await test("purge cancels Stripe subscriptions, erases personal data, blanks messages and retries failures", async () => {
    const { requestDatingDeletion, sweepDueDeletions } = await import("../src/server/purge.ts");
    const gone = await create("purge-gone");
    const peer = await create("purge-peer");
    const [ua, ub] = [gone.id, peer.id].sort();
    const match = (await query("INSERT INTO matches(user_a,user_b) VALUES($1,$2) RETURNING id", [ua, ub])).rows[0].id;
    const conv = (await query("INSERT INTO conversations(match_id) VALUES($1) RETURNING id", [match])).rows[0].id;
    await query("INSERT INTO messages(conversation_id,sender_id,body,client_id) VALUES($1,$2,'hello there',$3)", [conv, gone.id, randomUUID()]);
    await query("INSERT INTO likes(actor_id,target_id) VALUES($1,$2)", [gone.id, peer.id]);
    await query("INSERT INTO profile_photos(user_id,storage_key) VALUES($1,'purge-test-missing.webp')", [gone.id]);
    const sub = "sub_purge_" + randomUUID().slice(0, 8);
    await query("INSERT INTO subscriptions(user_id,provider_id,plan,status,expires_at) VALUES($1,$2,'plus','active',now()+interval '20 days')", [gone.id, sub]);
    await requestDatingDeletion(gone.id);
    await query("UPDATE users SET deletion_scheduled_for=now()-interval '1 minute' WHERE id=$1", [gone.id]);
    const cancelled: string[] = [];
    let failing = true;
    const fake = () =>
      ({
        cancelSubscription: async (id: string) => {
          if (failing) throw new Error("stripe down");
          cancelled.push(id);
        },
      }) as any;
    await sweepDueDeletions(500, fake); // Stripe fails: nothing purged, stays due
    assert.equal((await query("SELECT purged_at FROM users WHERE id=$1", [gone.id])).rows[0].purged_at, null);
    failing = false;
    await sweepDueDeletions(500, fake); // retry succeeds
    assert.deepEqual(cancelled, [sub]);
    const u = (await query("SELECT dob,email,purged_at FROM users WHERE id=$1", [gone.id])).rows[0];
    assert.equal(u.dob, null);
    assert.ok(u.purged_at);
    assert.ok(u.email.endsWith("@deleted.invalid"));
    const msg = (await query("SELECT body,deleted_at FROM messages WHERE sender_id=$1", [gone.id])).rows[0];
    assert.equal(msg.body.trim(), "");
    assert.ok(msg.deleted_at);
    assert.equal((await query("SELECT 1 FROM likes WHERE actor_id=$1", [gone.id])).rowCount, 0);
    assert.equal((await query("SELECT 1 FROM profile_photos WHERE user_id=$1", [gone.id])).rowCount, 0);
    assert.equal((await query("SELECT status FROM subscriptions WHERE provider_id=$1", [sub])).rows[0].status, "canceled");
    assert.equal((await query("SELECT name FROM profiles WHERE user_id=$1", [gone.id])).rows[0].name, "Deleted user");
  });
  await test("billing webhook signatures are verified, replay protected and cannot activate live events", async () => {
    const key = process.env.STRIPE_SECRET_KEY,
      secret = process.env.STRIPE_WEBHOOK_SECRET;
    process.env.STRIPE_SECRET_KEY = "sk_test_synthetic";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_synthetic";
    try {
      const stripe = new Stripe("sk_test_synthetic");
      let payload = JSON.stringify({
        id: "evt_synthetic_" + randomUUID(),
        type: "customer.created",
        livemode: false,
        data: { object: { metadata: { app: "meet-date-party" } } },
      });
      assert.equal(
        (
          await req("POST", "/webhooks/billing", payload, "", {
            "content-type": "application/json",
            "stripe-signature": "invalid",
          })
        ).statusCode,
        400,
      );
      const signature = stripe.webhooks.generateTestHeaderString({
        payload,
        secret: "whsec_synthetic",
      });
      for (let i = 0; i < 2; i++)
        assert.equal(
          (
            await req("POST", "/webhooks/billing", payload, "", {
              "content-type": "application/json",
              "stripe-signature": signature,
            })
          ).statusCode,
          200,
        );
      assert.equal(
        (await query("SELECT count(*)::int n FROM billing_events")).rows[0].n,
        1,
      );
      payload = JSON.stringify({
        id: "evt_live_" + randomUUID(),
        type: "customer.created",
        livemode: true,
        data: { object: { metadata: { app: "meet-date-party" } } },
      });
      assert.equal(
        (
          await req("POST", "/webhooks/billing", payload, "", {
            "content-type": "application/json",
            "stripe-signature": stripe.webhooks.generateTestHeaderString({
              payload,
              secret: "whsec_synthetic",
            }),
          })
        ).statusCode,
        400,
      );
      assert.equal(
        (await req("GET", "/subscriptions", undefined, d.cookie)).json().plan,
        "free",
      );
    } finally {
      if (key === undefined) delete process.env.STRIPE_SECRET_KEY;
      else process.env.STRIPE_SECRET_KEY = key;
      if (secret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
      else process.env.STRIPE_WEBHOOK_SECRET = secret;
    }
  });
  await test("an open chat learns that its match ended, without who or how; strangers still get nothing", async () => {
    const x = await create("ends-x"), y = await create("ends-y"), z = await create("ends-z");
    await complete(x, "Ends X");
    await complete(y, "Ends Y");
    await req("POST", "/discovery/" + y.id + "/like", {}, x.cookie);
    const m = (await req("POST", "/discovery/" + x.id + "/like", {}, y.cookie)).json();
    assert.ok(m.matched);
    const live = (await req("GET", "/conversations/" + m.conversationId + "/match", undefined, y.cookie)).json();
    assert.equal(live.ended, undefined);
    const mid = live.id;
    assert.equal((await req("DELETE", "/matches/" + mid, {}, x.cookie)).statusCode, 200);
    for (const c of [x, y]) {
      const r = await req("GET", "/conversations/" + m.conversationId + "/match", undefined, c.cookie);
      assert.equal(r.statusCode, 200, r.body);
      assert.equal(r.json().ended, true);
      assert.equal(r.json().status, undefined, "how it ended is not said");
      const msgs = await req("GET", "/conversations/" + m.conversationId + "/messages", undefined, c.cookie);
      assert.deepEqual([msgs.statusCode, msgs.json().items, msgs.json().ended], [200, [], true]);
    }
    assert.equal((await req("GET", "/conversations/" + m.conversationId + "/messages", undefined, z.cookie)).statusCode, 404);
    assert.equal((await req("GET", "/conversations/" + m.conversationId + "/match", undefined, z.cookie)).statusCode, 404);
  });
  await test("publishing while the photo waits for review goes live when staff approve the photo", async () => {
    const w = await create("waits-for-photo");
    await photo(w, false);
    const details = {
      name: "Robin",
      bio: "Synthetic profile waiting for its photo review.",
      city: "Berlin",
      latitude: 52.52,
      longitude: 13.405,
      location_consent: true,
      interests: ["Art"],
    };
    const r = await req("PATCH", "/profile/me", { ...details, complete: true, onboarding_step: 13 }, w.cookie);
    assert.equal(r.statusCode, 200, r.body);
    assert.deepEqual([r.json().complete, r.json().waiting], [false, "photo"]);
    const saved = (await req("GET", "/profile/me", undefined, w.cookie)).json();
    assert.equal(saved.bio, details.bio, "typed details are kept while the photo waits");
    assert.equal(saved.complete, false, "not visible before the photo is approved");
    // Missing details still answer with what to add.
    const other = await create("waits-missing-bio");
    await photo(other, false);
    const missing = await req("PATCH", "/profile/me", { ...details, bio: "", complete: true }, other.cookie);
    assert.equal(missing.statusCode, 400);
    await req(
      "PATCH",
      "/admin/photos/" + w.photo,
      { status: "approved", reason: "Controlled photo review" },
      d.cookie,
    ).then((x) => assert.equal(x.statusCode, 200, x.body));
    const live = (await req("GET", "/profile/me", undefined, w.cookie)).json();
    assert.equal(live.complete, true, "approval publishes the profile");
    assert.ok(
      (await query("SELECT 1 FROM notifications WHERE user_id=$1 AND body LIKE 'Your dating profile is live%'", [w.id])).rowCount,
    );
  });
  await test("photo moderation hook fails closed in production and manual reviews are audited", async () => {
    const mode = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    assert.equal(
      await new PhotoModerationProvider().review(Buffer.from("synthetic")),
      "pending",
    );
    if (mode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = mode;
    await photo(c, false);
    const mine = (
      await req("GET", "/profile/me", undefined, c.cookie)
    ).json();
    assert.ok(
      mine.photos.some(
        (p: any) => p.id === c.photo && p.moderation_status === "pending",
      ),
    );
    assert.equal(
      (await req("GET", "/media/" + c.photo, undefined, c.cookie)).statusCode,
      200,
    );
    assert.equal(
      (
        await req(
          "PATCH",
          "/admin/photos/" + c.photo,
          { status: "approved", reason: "Controlled photo review" },
          c.cookie,
        )
      ).statusCode,
      403,
    );
    await query(
      "INSERT INTO photo_checks(photo_id,result,scores,model) VALUES($1,'forbidden','[0,0,0,1,0]','fixture')",
      [c.photo],
    );
    const overview = (
      await req("GET", "/admin/overview", undefined, d.cookie)
    ).json();
    assert.ok(overview.pendingPhotos.some((p: any) => p.id === c.photo));
    assert.equal(
      (
        await req(
          "PATCH",
          "/admin/photos/" + c.photo,
          { status: "approved", reason: "Controlled photo review" },
          d.cookie,
        )
      ).statusCode,
      200,
    );
    assert.equal(
      (
        await query(
          "SELECT moderation_status FROM profile_photos WHERE id=$1",
          [c.photo],
        )
      ).rows[0].moderation_status,
      "approved",
    );
    assert.ok(
      (
        await query(
          "SELECT 1 FROM audit_events WHERE action='photo.approved' AND target_id=$1",
          [c.photo],
        )
      ).rowCount,
    );
    const filtered = (
      await req("GET", "/admin/overview?result=forbidden", undefined, d.cookie)
    ).json();
    assert.ok(filtered.pendingPhotos.some(
      (p: any) => p.id === c.photo && p.moderation_status === "approved" && p.model === "fixture",
    ));
    assert.equal(filtered.hasMorePhotos, false);
  });
  await test("provider-verified subscription lifecycle grants and revokes entitlements idempotently", async () => {
    const price = process.env.STRIPE_PREMIUM_PRICE;
    process.env.STRIPE_PREMIUM_PRICE = "price_controlled_test";
    const stripe = new Stripe("sk_test_controlled");
    const secret = "whsec_controlled";
    let status = "active";
    let deliveries = 0;
    const billingApp = await buildApp({
      billingProvider: () => ({
        name: "stripe-sandbox",
        checkout: async () => ({
          url: "https://checkout.stripe.com/controlled-test",
        }),
        verifyEvent: (raw, signature) =>
          stripe.webhooks.constructEvent(raw, signature, secret),
        cancelSubscription: async () => {},
        subscription: async () => {
          deliveries++;
          return {
            id: "sub_controlled_test",
            metadata: { app: "meet-date-party", userId: d.id, plan: "premium" },
            status,
            items: {
              data: [
                {
                  price: { id: "price_controlled_test" },
                  current_period_end: Math.floor(Date.now() / 1000) + 86400,
                },
              ],
            },
          } as unknown as Stripe.Subscription;
        },
      }),
    });
    async function deliver(id: string) {
      const payload = JSON.stringify({
        id,
        type: "customer.subscription.updated",
        livemode: false,
        data: {
          object: {
            id: "sub_controlled_test",
            metadata: { app: "meet-date-party" },
          },
        },
      });
      return billingApp.inject({
        method: "POST",
        url: "/api/v1/webhooks/billing",
        headers: {
          "content-type": "application/json",
          "stripe-signature": stripe.webhooks.generateTestHeaderString({
            payload,
            secret,
          }),
        },
        payload,
      });
    }
    try {
      assert.equal((await deliver("evt_controlled_active")).statusCode, 200);
      assert.equal((await req("GET", "/subscriptions", undefined, d.cookie)).json().history[0].catalogue_version, 1);
      assert.equal(
        (await req("GET", "/subscriptions", undefined, d.cookie)).json().plan,
        "premium",
      );
      assert.equal(
        (await req("GET", "/likes/received", undefined, d.cookie)).json().gated,
        undefined,
      );
      assert.equal((await deliver("evt_controlled_active")).statusCode, 200);
      assert.equal(
        deliveries,
        1,
        "replayed provider event must not reapply side effects",
      );
      status = "canceled";
      assert.equal((await deliver("evt_controlled_canceled")).statusCode, 200);
      assert.equal(
        (await req("GET", "/subscriptions", undefined, d.cookie)).json().plan,
        "free",
      );
    } finally {
      await billingApp.close();
      if (price === undefined) delete process.env.STRIPE_PREMIUM_PRICE;
      else process.env.STRIPE_PREMIUM_PRICE = price;
    }
  });
  await test("phase 9 rules: intent ranking, prompt validation, message-first, expiry and distance buckets", () => {
    assert.equal(intentRank("long_term", "long_term"), 0);
    assert.equal(intentRank("long_term", "long_term_open_short"), 1);
    assert.equal(intentRank("long_term", "short_term_fun"), 2);
    assert.equal(intentRank("new_friends", "event_companion"), 1);
    assert.equal(intentRank(null, "short_term_fun"), 1);
    const cands = [
      { id: "x", intention: "short_term_fun" as const },
      { id: "y", intention: "long_term_open_short" as const },
      { id: "z", intention: "long_term" as const },
      { id: "n", intention: null },
    ];
    assert.deepEqual(rankByIntent("long_term", cands).map((c) => c.id), ["z", "y", "n", "x"]);
    assert.deepEqual(
      rankByIntent("long_term", cands, { onlyMatching: true }).map((c) => c.id),
      ["z", "y"],
    );
    assert.deepEqual(
      rankByIntent("long_term", cands, { wanted: ["short_term_fun"] }).map((c) => c.id),
      ["x"],
    );
    assert.ok(promptsSchema.safeParse([{ id: "fun_fact", answer: "I juggle" }]).success);
    assert.ok(!promptsSchema.safeParse([{ id: "made_up", answer: "x" }]).success);
    assert.ok(!promptsSchema.safeParse([{ id: "fun_fact", answer: " " }]).success);
    assert.ok(
      !promptsSchema.safeParse([
        { id: "fun_fact", answer: "a" },
        { id: "fun_fact", answer: "b" },
      ]).success,
    );
    assert.ok(
      !promptsSchema.safeParse(
        ["fun_fact", "hot_take", "first_date", "comfort_food"].map((id) => ({ id, answer: "a" })),
      ).success,
    );
    const base = { firstLiker: "a", messageCount: 0 };
    assert.ok(canSendMessage({ ...base, sender: "b", senderMessageFirst: true, peerMessageFirst: false }));
    assert.ok(canSendMessage({ ...base, sender: "b", senderMessageFirst: false, peerMessageFirst: false }));
    assert.ok(!canSendMessage({ ...base, sender: "b", senderMessageFirst: true, peerMessageFirst: true }));
    assert.ok(canSendMessage({ ...base, sender: "a", senderMessageFirst: true, peerMessageFirst: true }));
    assert.ok(canSendMessage({ ...base, messageCount: 1, sender: "b", senderMessageFirst: true, peerMessageFirst: true }));
    const now = new Date("2026-01-10T00:00:00Z");
    const fresh = { expires_at: new Date("2026-01-11T00:00:00Z"), extended: false };
    const old = { expires_at: new Date("2026-01-09T00:00:00Z"), extended: false };
    assert.equal(matchState(fresh, 0, now), "pending");
    assert.equal(matchState(old, 0, now), "expired");
    assert.equal(matchState(old, 2, now), "active");
    assert.equal(matchState({ expires_at: null }, 0, now), "active");
    assert.ok(canExtend(fresh, 0, now));
    assert.ok(!canExtend({ ...fresh, extended: true }, 0, now));
    assert.ok(!canExtend(old, 0, now));
    assert.equal(coarseDistance(0.3), 5);
    assert.equal(coarseDistance(12.4), 10);
    assert.equal(coarseDistance(13), 15);
    assert.equal(coarseDistance(null), null);
  });
  const e9 = await create("phase9-e"),
    f9 = await create("phase9-f"),
    g9 = await create("phase9-g");
  await complete(e9, "Echo");
  await complete(f9, "Foxtrot");
  await complete(g9, "Golf");
  for (const x of [a, b, c, d])
    await req("PATCH", "/profile/me", { visible: false }, x.cookie);
  await test("profiles store intentions, inclusive identity and validated prompts; orientation and coordinates stay private", async () => {
    let r = await req(
      "PATCH",
      "/profile/me",
      {
        intention: "long_term",
        gender_identity: "Genderqueer",
        pronouns: "they/them",
        orientation: "Queer",
        prompts: [{ id: "fun_fact", answer: "I can name every moon of Mars." }],
        latitude: 52.5212,
        longitude: 13.4101,
      },
      f9.cookie,
    );
    assert.equal(r.statusCode, 200, r.body);
    assert.equal(
      (await req("PATCH", "/profile/me", { prompts: [{ id: "nope", answer: "x" }] }, f9.cookie)).statusCode,
      400,
    );
    assert.equal((await req("PATCH", "/profile/me", { intention: "casual" }, f9.cookie)).statusCode, 400);
    await req("PATCH", "/profile/me", { intention: "long_term" }, e9.cookie);
    await req("PATCH", "/profile/me", { intention: "short_term_fun" }, g9.cookie);
    const ours = (x: any[]) => x.filter((p: any) => [f9.id, g9.id].includes(p.id));
    const items = ours((await req("GET", "/discovery", undefined, e9.cookie)).json().items);
    assert.deepEqual(items.map((p: any) => p.id), [f9.id, g9.id], "exact intention ranks first");
    const fp = items[0];
    assert.equal(fp.intention, "long_term");
    assert.equal(fp.pronouns, "they/them");
    assert.equal(fp.gender_identity, "Genderqueer");
    assert.equal(fp.prompts[0].id, "fun_fact");
    assert.ok(!("orientation" in fp), "orientation is private by default");
    assert.ok(!("latitude" in fp) && !("longitude" in fp));
    assert.equal(fp.distance % 5, 0, "distance is bucketed to 5 km");
    assert.equal(fp.distance, 5);
    await req("PATCH", "/profile/me", { orientation_visible: true }, f9.cookie);
    assert.equal(
      (await req("GET", "/discovery/" + f9.id, undefined, e9.cookie)).json().orientation,
      "Queer",
    );
    r = await req(
      "PATCH",
      "/profile/preferences",
      { min_age: 18, max_age: 60, distance_km: 100, genders: ["nonbinary"], only_matching_intentions: true },
      e9.cookie,
    );
    assert.equal(r.statusCode, 200, r.body);
    assert.deepEqual(
      ours((await req("GET", "/discovery", undefined, e9.cookie)).json().items).map((p: any) => p.id),
      [f9.id],
      "incompatible intentions excluded only when chosen",
    );
    await req(
      "PATCH",
      "/profile/preferences",
      { min_age: 18, max_age: 60, distance_km: 100, genders: ["nonbinary"], only_matching_intentions: false },
      e9.cookie,
    );
    const options = (await req("GET", "/options", undefined, e9.cookie)).json();
    assert.ok(options.prompts.length >= 10 && options.intentions.includes("event_companion"));
  });
  await test("prompt comments are validated and become the opening message on match; message-first and expiry rules apply", async () => {
    assert.equal(
      (await req("POST", "/discovery/" + f9.id + "/like", { target: { kind: "prompt", ref: "hot_take" }, comment: "Hi" }, e9.cookie)).statusCode,
      400,
      "cannot comment on a prompt the profile does not have",
    );
    assert.equal(
      (await req("POST", "/discovery/" + f9.id + "/like", { comment: "Hi" }, e9.cookie)).statusCode,
      400,
    );
    await req("PATCH", "/profile/me", { message_first: true }, e9.cookie);
    await req("PATCH", "/profile/me", { message_first: true }, f9.cookie);
    let r = await req(
      "POST",
      "/discovery/" + e9.id + "/like",
      { target: { kind: "photo", ref: e9.photo } },
      f9.cookie,
    );
    assert.equal(r.statusCode, 200, r.body);
    r = await req(
      "POST",
      "/discovery/" + f9.id + "/like",
      { target: { kind: "prompt", ref: "fun_fact" }, comment: "Deimos or Phobos?" },
      e9.cookie,
    );
    assert.equal(r.statusCode, 200, r.body);
    assert.ok(r.json().matched);
    const cid = r.json().conversationId,
      mid = r.json().matchId;
    let m = (await req("GET", "/matches/" + mid, undefined, e9.cookie)).json();
    assert.equal(m.state, "pending");
    assert.equal(m.message_first_rule, true);
    assert.equal(m.can_message, false, "second liker waits when both chose I message first");
    assert.equal(
      (await req("GET", "/conversations/" + cid + "/messages", undefined, e9.cookie)).json().items.length,
      0,
      "a comment from the second liker is held back by the message-first rule",
    );
    assert.equal(
      (await req("POST", "/conversations/" + cid + "/messages", { body: "Hello", clientId: randomUUID() }, e9.cookie)).statusCode,
      403,
    );
    assert.equal(
      (await req("POST", "/matches/" + mid + "/extend", {}, e9.cookie)).statusCode,
      200,
    );
    assert.equal(
      (await req("POST", "/matches/" + mid + "/extend", {}, f9.cookie)).statusCode,
      409,
      "extend is one-time",
    );
    await query("UPDATE matches SET expires_at=now()-interval '1 minute' WHERE id=$1", [mid]);
    m = (await req("GET", "/matches/" + mid, undefined, f9.cookie)).json();
    assert.equal(m.state, "expired");
    assert.equal(m.can_message, false);
    assert.equal(
      (await req("POST", "/conversations/" + cid + "/messages", { body: "Hello", clientId: randomUUID() }, f9.cookie)).statusCode,
      410,
    );
    await query("UPDATE matches SET expires_at=now()+interval '1 hour' WHERE id=$1", [mid]);
    assert.equal(
      (await req("POST", "/conversations/" + cid + "/messages", { body: "Hello first", clientId: randomUUID() }, f9.cookie)).statusCode,
      201,
    );
    assert.equal(
      (await req("POST", "/conversations/" + cid + "/messages", { body: "Hi back", clientId: randomUUID() }, e9.cookie)).statusCode,
      201,
    );
    await query("UPDATE matches SET expires_at=now()-interval '1 minute' WHERE id=$1", [mid]);
    m = (await req("GET", "/matches/" + mid, undefined, e9.cookie)).json();
    assert.equal(m.state, "active", "a conversation that started never expires");
    const list = (await req("GET", "/matches", undefined, e9.cookie)).json().items;
    assert.ok(!("a_first" in list[0]) && "state" in list[0]);
  });
  await test("a single message-first user does not restrict the other, and comments open the conversation", async () => {
    await req("PATCH", "/profile/me", { message_first: false }, e9.cookie);
    await req("PATCH", "/profile/me", { prompts: [{ id: "first_date", answer: "Night market" }] }, g9.cookie);
    let r = await req("POST", "/discovery/" + g9.id + "/like", { target: { kind: "prompt", ref: "first_date" }, comment: "Which one?" }, e9.cookie);
    assert.equal(r.statusCode, 200, r.body);
    r = await req("POST", "/discovery/" + e9.id + "/like", {}, g9.cookie);
    assert.ok(r.json().matched);
    const msgs = (await req("GET", "/conversations/" + r.json().conversationId + "/messages", undefined, g9.cookie)).json().items;
    assert.equal(msgs.length, 1);
    assert.equal(msgs[0].sender_id, e9.id);
    assert.match(msgs[0].body, /My ideal first date[\s\S]*Which one\?/);
    const m = (await req("GET", "/matches/" + r.json().matchId, undefined, g9.cookie)).json();
    assert.equal(m.state, "active");
    assert.equal(m.can_message, true);
  });
  await test("report categories are validated and photo verification is reviewed by admins", async () => {
    assert.equal(
      (await req("POST", "/users/" + g9.id + "/report", { reason: "Synthetic concern", category: "bogus" }, e9.cookie)).statusCode,
      400,
    );
    assert.equal(
      (await req("POST", "/users/" + g9.id + "/report", { reason: "Synthetic concern", category: "harassment" }, e9.cookie)).statusCode,
      201,
    );
    assert.equal(
      (await req("POST", "/verification/photo", { photoId: f9.photo }, e9.cookie)).statusCode,
      400,
      "only your own approved photo",
    );
    let r = await req("POST", "/verification/photo", { photoId: e9.photo }, e9.cookie);
    assert.equal(r.statusCode, 201, r.body);
    const vid = r.json().id;
    assert.equal((await req("POST", "/verification/photo", { photoId: e9.photo }, e9.cookie)).statusCode, 409);
    assert.equal((await req("GET", "/verification", undefined, e9.cookie)).json().latest.status, "pending");
    assert.equal(
      (await req("PATCH", "/admin/verifications/" + vid, { status: "verified", reason: "Matches photo" }, f9.cookie)).statusCode,
      403,
    );
    await query("UPDATE users SET role='admin' WHERE id=$1", [g9.id]);
    const ov = (await req("GET", "/admin/overview", undefined, g9.cookie)).json();
    assert.ok(ov.pendingVerifications.some((v: any) => v.id === vid));
    assert.ok(ov.reports.some((x: any) => x.category === "harassment"));
    r = await req("PATCH", "/admin/verifications/" + vid, { status: "verified", reason: "Matches photo" }, g9.cookie);
    assert.equal(r.statusCode, 200, r.body);
    const v = (await req("GET", "/verification", undefined, e9.cookie)).json();
    assert.equal(v.verified, true);
    assert.equal(v.latest.status, "verified");
    assert.ok(
      (await query("SELECT 1 FROM audit_events WHERE action='verification.verified' AND target_id=$1", [vid])).rowCount,
    );
    await query("UPDATE users SET role='user' WHERE id=$1", [g9.id]);
  });
  await test("logout revokes its session", async () => {
    assert.equal(
      (await req("POST", "/auth/logout", {}, b.cookie)).statusCode,
      200,
    );
    assert.equal(
      (await req("GET", "/profile/me", undefined, b.cookie)).statusCode,
      401,
    );
  });
} finally {
  for (const ws of sockets) ws.terminate();
  await app.close();
  const files = (await query("SELECT storage_key FROM profile_photos")).rows;
  for (const f of files)
    await unlink(".data/media/" + f.storage_key).catch(() => {});
  await pool.end();
  await adminPool.query(`DROP SCHEMA ${schema} CASCADE`);
  await adminPool.end();
}
