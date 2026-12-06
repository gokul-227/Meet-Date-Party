// CODE-008: the discovery query was reworked to exclude likes/passes in SQL.
// This test seeds varied synthetic profiles and checks that GET /discovery
// returns the same ids as the previous in-memory implementation (reproduced
// below as `legacyDiscovery`), in the same rank order apart from ties, which are
// now broken by last active (desc) then id.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { rankByIntent, intentRank } from "../src/server/features.ts";
import { hash, passwordHash, age, distance } from "../src/server/security.ts";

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
await query(await readFile("migrations/003_intentions_prompts_safety.sql", "utf8"));
const app = await buildApp();

/** Verbatim copy of the pre-CODE-008 eligibility + discovery logic. */
async function legacyDiscovery(user: string, offset: number, limit: number) {
  const mine = (
    await query(
      `SELECT p.*,u.dob,u.email_verified,u.status,d.min_age,d.max_age,d.distance_km,d.genders FROM profiles p JOIN users u ON u.id=p.user_id JOIN discovery_preferences d ON d.user_id=p.user_id WHERE p.user_id=$1`,
      [user],
    )
  ).rows[0];
  let ids: string[] = [];
  if (mine?.complete && mine.email_verified && mine.visible && mine.status === "active") {
    const candidates = (
      await query(
        `SELECT p.*,u.dob,d.min_age,d.max_age,d.distance_km,d.genders FROM profiles p JOIN users u ON u.id=p.user_id JOIN discovery_preferences d ON d.user_id=p.user_id WHERE u.id<>$1 AND ($2::uuid IS NULL OR u.id=$2) AND u.status='active' AND u.email_verified AND p.complete AND p.visible AND NOT EXISTS(SELECT 1 FROM blocks WHERE (actor_id=$1 AND target_id=u.id) OR (actor_id=u.id AND target_id=$1)) AND NOT EXISTS(SELECT 1 FROM matches WHERE (user_a=least($1::uuid,u.id) AND user_b=greatest($1::uuid,u.id)))`,
        [user, null],
      )
    ).rows;
    ids = candidates
      .filter(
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
      )
      .map((p) => p.user_id as string);
  }
  const seen = (
    await query(
      "SELECT target_id FROM likes WHERE actor_id=$1 UNION SELECT target_id FROM passes WHERE actor_id=$1",
      [user],
    )
  ).rows.map((x) => x.target_id);
  const unseen = ids.filter((x) => !seen.includes(x));
  const pref = (
    await query(
      "SELECT p.intention,d.intentions,d.only_matching_intentions FROM profiles p JOIN discovery_preferences d ON d.user_id=p.user_id WHERE p.user_id=$1",
      [user],
    )
  ).rows[0];
  const intents = (
    await query(
      "SELECT user_id AS id,intention FROM profiles WHERE user_id=ANY($1::uuid[])",
      [unseen],
    )
  ).rows;
  return rankByIntent(
    pref?.intention || null,
    unseen.map((x) => ({
      id: x,
      intention: intents.find((i) => i.id === x)?.intention || null,
    })),
    { onlyMatching: pref?.only_matching_intentions, wanted: pref?.intentions },
  )
    .map((x) => x.id)
    .slice(offset, offset + limit);
}

// Deterministic pseudo-random generator so failures are reproducible.
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
const INTENTS = [null, "long_term", "long_term_open_short", "short_term_fun", "new_friends", "figuring_it_out", "event_companion"];
const GENDERS = ["woman", "man", "nonbinary"];

const users: { id: string; cookie: string }[] = [];
for (let i = 0; i < 60; i++) {
  const year = 1960 + Math.floor(rnd() * 46);
  const id = (
    await query(
      "INSERT INTO users(email,password_hash,dob,email_verified,status) VALUES($1,$2,$3,$4,$5) RETURNING id",
      [`${schema}-${i}@example.test`, passwordHash("x"), `${year}-06-15`, rnd() > 0.05, rnd() > 0.05 ? "active" : "suspended"],
    )
  ).rows[0].id as string;
  const consent = rnd() > 0.1;
  await query(
    "INSERT INTO profiles(user_id,name,gender,latitude,longitude,location_consent,complete,visible,intention) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [id, "P" + i, pick(GENDERS), rnd() > 0.05 ? 52 + rnd() * 2 : null, 13 + rnd() * 2, consent, rnd() > 0.05, rnd() > 0.05, pick(INTENTS)],
  );
  const minAge = 18 + Math.floor(rnd() * 20);
  const wanted = rnd() > 0.7 ? [pick(INTENTS.slice(1)), pick(INTENTS.slice(1))] : [];
  await query(
    "INSERT INTO discovery_preferences(user_id,min_age,max_age,distance_km,genders,intentions,only_matching_intentions) VALUES($1,$2,$3,$4,$5,$6,$7)",
    [id, minAge, minAge + 10 + Math.floor(rnd() * 40), 20 + Math.floor(rnd() * 300), rnd() > 0.3 ? GENDERS : [pick(GENDERS), pick(GENDERS)], [...new Set(wanted)], rnd() > 0.7],
  );
  const t = randomUUID() + randomUUID();
  await query("INSERT INTO user_sessions VALUES($1,$2,now()+interval '7 days',now())", [hash(t), id]);
  users.push({ id, cookie: "sid=" + t });
  // Spread "last active" so the tie-break is exercised (some share a value).
  await query("UPDATE profiles SET updated_at=now()-make_interval(days=>$2) WHERE user_id=$1", [id, Math.floor(rnd() * 10) + 30]);
  if (rnd() > 0.5) await query("UPDATE user_sessions SET created_at=now()-make_interval(days=>$2) WHERE user_id=$1", [id, Math.floor(rnd() * 20)]);
}
// Likes, passes, blocks and matches between random pairs.
for (let i = 0; i < 400; i++) {
  const a = pick(users).id, b = pick(users).id;
  if (a === b) continue;
  const r = rnd();
  if (r < 0.4) await query("INSERT INTO likes(actor_id,target_id) VALUES($1,$2) ON CONFLICT DO NOTHING", [a, b]);
  else if (r < 0.8) await query("INSERT INTO passes(actor_id,target_id) VALUES($1,$2) ON CONFLICT DO NOTHING", [a, b]);
  else if (r < 0.9) await query("INSERT INTO blocks(actor_id,target_id) VALUES($1,$2) ON CONFLICT DO NOTHING", [a, b]);
}

try {
  await test("discovery matches the legacy set and order apart from ties", async () => {
    let nonEmpty = 0;
    const get = async (cookie: string, offset: number, limit: number) => {
      const r = await app.inject({
        method: "GET",
        url: `/api/v1/discovery?offset=${offset}&limit=${limit}`,
        headers: { origin: "http://127.0.0.1:5179", cookie },
      });
      return r.statusCode === 200 ? (r.json().items.map((p: any) => p.id) as string[]) : null;
    };
    for (const u of users) {
      const all = await get(u.cookie, 0, 50);
      if (!all) continue; // suspended/unverified viewers are rejected earlier
      // Same set as the legacy implementation (seed has < 50 candidates).
      const legacy = await legacyDiscovery(u.id, 0, 1000);
      assert.ok(legacy.length <= 50);
      assert.deepEqual([...all].sort(), [...legacy].sort(), `set for viewer ${u.id}`);
      // Same order apart from ties: the intent-rank sequence is identical.
      const mine = (await query("SELECT intention FROM profiles WHERE user_id=$1", [u.id])).rows[0]?.intention || null;
      const intents = new Map(
        (await query("SELECT user_id,intention FROM profiles WHERE user_id=ANY($1::uuid[])", [all])).rows.map((x) => [x.user_id, x.intention || null]),
      );
      const ranks = (ids: string[]) => ids.map((x) => intentRank(mine, intents.get(x)));
      assert.deepEqual(ranks(all), ranks(legacy), `rank order for viewer ${u.id}`);
      // Ties are broken by last active desc, then id.
      const active = new Map(
        (
          await query(
            "SELECT p.user_id,GREATEST(p.updated_at,(SELECT max(s.created_at) FROM user_sessions s WHERE s.user_id=p.user_id)) a FROM profiles p WHERE p.user_id=ANY($1::uuid[])",
            [all],
          )
        ).rows.map((x) => [x.user_id, x.a ? new Date(x.a).getTime() : -Infinity]),
      );
      for (let i = 1; i < all.length; i++) {
        const [a, b] = [all[i - 1], all[i]];
        if (intentRank(mine, intents.get(a)) !== intentRank(mine, intents.get(b))) continue;
        const ok = active.get(a)! > active.get(b)! || (active.get(a) === active.get(b) && a < b);
        assert.ok(ok, `tie-break order for viewer ${u.id} at ${i}`);
      }
      // Paging is stable: pages concatenate to the full list.
      const paged = [
        ...(await get(u.cookie, 0, 5))!,
        ...(await get(u.cookie, 5, 5))!,
        ...(await get(u.cookie, 10, 40))!,
      ];
      assert.deepEqual(paged, all, `paging for viewer ${u.id}`);
      if (all.length) nonEmpty++;
    }
    assert.ok(nonEmpty > 5, "seed data should produce non-empty discovery pages");
  });
} finally {
  await app.close();
  await pool.end();
  await adminPool.query(`DROP SCHEMA ${schema} CASCADE`);
  await adminPool.end();
}
