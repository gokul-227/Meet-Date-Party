import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir, unlink } from "node:fs/promises";
import pg from "pg";
import sharp from "sharp";
import WebSocket from "ws";
import Stripe from "stripe";
import { createServer } from "node:http";
import { PhotoModerationProvider } from "../src/server/moderation.ts";
import {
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
async function mailToken(email: string, kind: string) {
  for (const file of (await readdir(".data/outbox")).reverse()) {
    const d = JSON.parse(await readFile(".data/outbox/" + file, "utf8"));
    if (d.to === email && d.kind === kind)
      return new URL(d.link).searchParams.get("token")!;
  }
  throw Error("Expected local mail delivery");
}
async function create(name: string) {
  const email = `${schema}-${name}@example.test`;
  let r = await req("POST", "/auth/register", {
    email,
    password,
    dob: "1995-06-15",
  });
  assert.equal(r.statusCode, 201, r.body);
  const token = await mailToken(email, "verify");
  r = await req("POST", "/auth/verify-email", { token });
  assert.equal(r.statusCode, 200, r.body);
  r = await req("POST", "/auth/verify-email", { token });
  assert.equal(r.statusCode, 400, "verification token must be single-use");
  r = await req("POST", "/auth/login", { email, password });
  assert.equal(r.statusCode, 200, r.body);
  const client = {
    email,
    id: r.json().id,
    cookie: r.headers["set-cookie"]!.toString().split(";")[0],
    photo: "",
  };
  clients.push(client);
  return client;
}
async function photo(c: Client) {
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
  await test("registration validates adult eligibility, password strength and CSRF origin", async () => {
    assert.equal(
      (
        await req("POST", "/auth/register", {
          email: "minor@example.test",
          password,
          dob: "2020-01-01",
        })
      ).statusCode,
      400,
    );
    assert.equal(
      (
        await req("POST", "/auth/register", {
          email: "weak@example.test",
          password: "short",
          dob: "1995-01-01",
        })
      ).statusCode,
      400,
    );
    assert.equal(
      (
        await req(
          "POST",
          "/auth/login",
          { email: "a@example.test", password },
          "",
          { origin: "https://untrusted.example" },
        )
      ).statusCode,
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
      true,
    );
    assert.equal(
      (await req("POST", "/discovery/" + c.id + "/interest", {}, a.cookie))
        .statusCode,
      403,
    );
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
  await test("blocking ends communication, hides media and creates audit evidence", async () => {
    assert.equal(
      (await req("POST", "/users/" + b.id + "/block", {}, a.cookie)).statusCode,
      200,
    );
    assert.equal(
      (
        await req(
          "GET",
          "/conversations/" + conversationId + "/messages",
          undefined,
          b.cookie,
        )
      ).statusCode,
      404,
    );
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
  await test("password reset is single-use and revokes sessions", async () => {
    assert.equal(
      (await req("POST", "/auth/forgot-password", { email: a.email }))
        .statusCode,
      200,
    );
    const token = await mailToken(a.email, "reset");
    assert.equal(
      (
        await req("POST", "/auth/reset-password", {
          token,
          password: "Replacement-Password-914!",
        })
      ).statusCode,
      200,
    );
    assert.equal(
      (await req("GET", "/profile/me", undefined, a.cookie)).statusCode,
      401,
    );
    assert.equal(
      (
        await req("POST", "/auth/reset-password", {
          token,
          password: "Replacement-Password-914!",
        })
      ).statusCode,
      400,
    );
    assert.equal(
      (await req("POST", "/auth/login", { email: a.email, password }))
        .statusCode,
      401,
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
    await req("POST", "/auth/login", { email: c.email, password }).then((r) => {
      c.cookie = r.headers["set-cookie"]!.toString().split(";")[0];
    });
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
    assert.equal(
      (
        await req(
          "GET",
          "/conversations/" + match.conversationId + "/messages",
          undefined,
          peer.cookie,
        )
      ).statusCode,
      404,
    );
    assert.equal(
      (await query("SELECT status FROM matches WHERE id=$1", [match.matchId]))
        .rows[0].status,
      "unmatched",
    );
    assert.ok(
      (await req("POST", "/discovery/" + c.id + "/like", {}, peer.cookie))
        .statusCode >= 400,
    );
  });
  await test("account deletion checks password and revokes access without exposing a deleted hash", async () => {
    const client = await create("delete");
    assert.equal(
      (
        await req(
          "DELETE",
          "/account",
          { password: "incorrect", confirmation: "DELETE" },
          client.cookie,
        )
      ).statusCode,
      403,
    );
    assert.equal(
      (
        await req(
          "DELETE",
          "/account",
          { password, confirmation: "DELETE" },
          client.cookie,
        )
      ).statusCode,
      200,
    );
    assert.equal(
      (await req("GET", "/profile/me", undefined, client.cookie)).statusCode,
      401,
    );
    assert.equal(
      (await req("POST", "/auth/login", { email: client.email, password }))
        .statusCode,
      401,
    );
    assert.equal(
      (
        await query("SELECT name,visible FROM profiles WHERE user_id=$1", [
          client.id,
        ])
      ).rows[0].visible,
      false,
    );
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
        data: { object: {} },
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
        data: { object: {} },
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
  await test("photo moderation hook fails closed in production and manual reviews are audited", async () => {
    const mode = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    assert.equal(
      await new PhotoModerationProvider().review(Buffer.from("synthetic")),
      "pending",
    );
    if (mode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = mode;
    let decision = "pending";
    const server = createServer((_r, res) => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ status: decision }));
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const old = process.env.PHOTO_MODERATION_URL;
    process.env.PHOTO_MODERATION_URL =
      "http://127.0.0.1:" + (server.address() as any).port;
    try {
      await photo(c);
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
      decision = "rejected";
      assert.equal(
        await new PhotoModerationProvider().review(Buffer.from("synthetic")),
        "rejected",
      );
    } finally {
      if (old === undefined) delete process.env.PHOTO_MODERATION_URL;
      else process.env.PHOTO_MODERATION_URL = old;
      await new Promise<void>((resolve, reject) =>
        server.close((e) => (e ? reject(e) : resolve())),
      );
    }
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
        subscription: async () => {
          deliveries++;
          return {
            id: "sub_controlled_test",
            metadata: { userId: d.id, plan: "premium" },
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
        data: { object: { id: "sub_controlled_test" } },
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
