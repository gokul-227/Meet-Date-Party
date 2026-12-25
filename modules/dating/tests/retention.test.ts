// Data retention sweep: deletes exactly what the policy names once it is past its period, and nothing else.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";
const base = process.env.DATING_DATABASE_URL || "postgres://pairly:pairly_local@127.0.0.1:55439/pairly";
const admin = new pg.Pool({ connectionString: base });
const schema = "retention_" + randomUUID().replaceAll("-", "");
await admin.query(`CREATE SCHEMA ${schema}`);
const u = new URL(base);
u.searchParams.set("options", `-c search_path=${schema},public`);
process.env.DATABASE_URL = u.toString();
const { query, pool } = await import("../src/server/db.ts");
for (const f of (await import("node:fs")).readdirSync("migrations").filter((f) => f.endsWith(".sql")).sort())
  await query(await readFile("migrations/" + f, "utf8"));
const { applyRetention, RETENTION_DAYS } = await import("../src/server/retention.ts");

after(async () => {
  await pool.end();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
});

const ago = (days: number) => new Date(Date.now() - days * 86_400_000);

test("retention deletes old handled reports, moderation, staff audit and notifications only", async () => {
  const user = (await query("INSERT INTO users(email,password_hash,dob) VALUES($1,'x','1990-01-01') RETURNING id", [randomUUID() + "@example.test"])).rows[0].id as string;
  const report = async (status: string, days: number) =>
    (await query("INSERT INTO reports(reporter_id,target_id,reason,status,created_at) VALUES($1,$1,'r',$2,$3) RETURNING id", [user, status, ago(days)])).rows[0].id;
  const mod = async (days: number) =>
    (await query("INSERT INTO moderation_actions(admin_id,target_id,action,reason,created_at) VALUES($1,$1,'suspend','r',$2) RETURNING id", [user, ago(days)])).rows[0].id;
  const audit = async (action: string, days: number) =>
    (await query("INSERT INTO audit_events(actor_id,action,target_id,created_at) VALUES($1,$2,$1,$3) RETURNING id", [user, action, ago(days)])).rows[0].id;
  const note = async (days: number) =>
    (await query("INSERT INTO notifications(user_id,kind,body,created_at) VALUES($1,'match','b',$2) RETURNING id", [user, ago(days)])).rows[0].id;

  const gone = {
    reports: [await report("resolved", RETENTION_DAYS.reports + 1), await report("dismissed", RETENTION_DAYS.reports + 9)],
    moderation_actions: [await mod(RETENTION_DAYS.moderation + 1)],
    audit_events: [await audit("moderation.suspended", RETENTION_DAYS.staffAudit + 1), await audit("verification.verified", RETENTION_DAYS.staffAudit + 1), await audit("photo.rejected", RETENTION_DAYS.staffAudit + 1)],
    notifications: [await note(RETENTION_DAYS.notifications + 1), await note(RETENTION_DAYS.notifications + 2)],
  };
  const kept = {
    reports: [await report("open", RETENTION_DAYS.reports + 500), await report("resolved", RETENTION_DAYS.reports - 1)],
    moderation_actions: [await mod(RETENTION_DAYS.moderation - 1)],
    audit_events: [await audit("moderation.suspended", RETENTION_DAYS.staffAudit - 1), await audit("verification.request", 4000), await audit("block", 4000), await audit("account.purge", 4000)],
    notifications: [await note(RETENTION_DAYS.notifications - 1)],
  };
  const r = await applyRetention({ batch: 1 });
  assert.deepEqual(r, { reports: 2, moderation: 1, staffAudit: 3, notifications: 2 });
  for (const [table, ids] of Object.entries(gone))
    for (const id of ids) assert.equal((await query(`SELECT 1 FROM ${table} WHERE id=$1`, [id])).rowCount, 0, `${table} ${id} should be deleted`);
  for (const [table, ids] of Object.entries(kept))
    for (const id of ids) assert.equal((await query(`SELECT 1 FROM ${table} WHERE id=$1`, [id])).rowCount, 1, `${table} ${id} should be kept`);
  assert.deepEqual(await applyRetention(), { reports: 0, moderation: 0, staffAudit: 0, notifications: 0 });
});
