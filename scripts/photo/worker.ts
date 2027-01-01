import pg from "pg";
import { open } from "node:fs/promises";
import { setting } from "@/lib/platform-settings";
import { classify, score } from "./check";
const model = "MobileNetV2-8e7dddbb";
async function image(key: string) {
  if (!/^[a-f0-9-]{36}\.webp$/.test(key)) return null;
  const file = await open("modules/dating/.data/media/" + key, "r");
  try {
    return (await file.stat()).size <= 8000000 ? await file.readFile() : null;
  } finally {
    await file.close();
  }
}
export async function checkPhotos() {
  if (
    !process.env.DATING_DATABASE_URL ||
    !(await setting("photos.enabled", false))
  )
    return;
  const client = new pg.Client({
    connectionString: process.env.DATING_DATABASE_URL,
  });
  await client.connect();
  try {
    if (
      !(await client.query("SELECT pg_try_advisory_lock(791042) AS acquired"))
        .rows[0].acquired
    )
      return;
    const batch =
      await client.query(`SELECT f.id,f.storage_key,f.user_id FROM profile_photos f
 LEFT JOIN photo_checks c ON c.photo_id=f.id
 WHERE f.moderation_status='pending' AND c.photo_id IS NULL ORDER BY f.created_at LIMIT 3`);
    for (const row of batch.rows) {
      if (!(await setting("photos.enabled", false))) break;
      const bytes = await image(row.storage_key).catch(() => null);
      const scores = bytes ? await score(bytes) : null;
      await client.query("BEGIN");
      const current = await client.query(
        "SELECT id FROM profile_photos WHERE id=$1 AND moderation_status='pending' AND storage_key=$2 FOR UPDATE",
        [row.id, row.storage_key],
      );
      if (!current.rowCount) {
        await client.query("ROLLBACK");
        continue;
      }
      let cleared = false;
      if (bytes && scores) {
        const prior = await client.query(
          `SELECT f.storage_key FROM profile_photos f JOIN users u ON u.id=f.user_id
 WHERE f.user_id=$1 AND u.status='active' AND u.dob<=CURRENT_DATE-interval '18 years'
 AND f.moderation_status='approved'
 AND EXISTS(SELECT FROM audit_events WHERE target_id=f.id AND action='photo.approved' AND actor_id IS NOT NULL)
 AND NOT EXISTS(SELECT FROM reports WHERE target_id=u.id)
 AND NOT EXISTS(SELECT FROM blocks WHERE target_id=u.id OR actor_id=u.id)
 FOR SHARE OF f,u`,
          [row.user_id],
        );
        for (const copy of prior.rows) {
          const other = await image(copy.storage_key).catch(() => null);
          if (other?.equals(bytes)) {
            cleared = true;
            break;
          }
        }
      }
      const result = classify(
        scores,
        cleared,
        await setting("photos.safe", 99),
        await setting("photos.priority", 98),
      );
      if (!(await setting("photos.enabled", false))) {
        await client.query("ROLLBACK");
        break;
      }
      await client.query(
        "INSERT INTO photo_checks(photo_id,result,scores,model) VALUES($1,$2,$3,$4)",
        [row.id, result, JSON.stringify(scores), model],
      );
      await client.query(
        "INSERT INTO audit_events(action,target_id) VALUES($1,$2)",
        ["photo.check." + JSON.stringify({ result, scores, model }), row.id],
      );
      if (result === "safe")
        await client.query(
          "UPDATE profile_photos SET moderation_status='approved' WHERE id=$1",
          [row.id],
        );
      await client.query("COMMIT");
    }
  } finally {
    await client.end();
  }
}
