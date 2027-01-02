import pg from "pg";
import { open } from "node:fs/promises";
import { notify } from "@/lib/discovery/events-data";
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
/**
 * A profile can only be published with an approved photo. If the member already asked to publish and everything
 * else is there (the same rule as the dating service's readyToPublish), the profile goes live now; either way the
 * member hears what the approval means for them.
 */
async function tellMember(client: pg.Client, datingUserId: string) {
  const live = await client.query(
    `UPDATE profiles p SET complete=true,updated_at=now() FROM users u WHERE p.user_id=$1 AND u.id=p.user_id AND NOT p.complete
     AND p.onboarding_step>=13 AND u.email_verified AND p.name<>'' AND p.bio<>'' AND p.location_consent
     AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL AND cardinality(p.interests)>0
     AND EXISTS(SELECT 1 FROM profile_photos WHERE user_id=$1 AND moderation_status='approved') RETURNING p.user_id`,
    [datingUserId],
  );
  const open = await client.query(
    "SELECT i.fo_user_id, p.complete FROM identity_links i JOIN profiles p ON p.user_id=i.dating_user_id WHERE i.dating_user_id=$1",
    [datingUserId],
  );
  const who = open.rows[0]?.fo_user_id;
  if (!who) return;
  if (live.rowCount)
    await notify([who], "dating_account", "Dating: Your dating profile is live. People can now find you in Discover.", "/dating/discover");
  else if (!open.rows[0].complete)
    await notify([who], "dating_account", "Dating: Your photo is approved. Finish your dating profile.", "/dating/onboarding");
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
      // Only an adult, active account nobody has reported or blocked, without an earlier rejected photo.
      const standing = await client.query(
        `SELECT 1 FROM users u WHERE u.id=$1 AND u.status='active' AND u.dob<=CURRENT_DATE-interval '18 years'
 AND NOT EXISTS(SELECT FROM reports WHERE target_id=u.id)
 AND NOT EXISTS(SELECT FROM blocks WHERE target_id=u.id)
 AND NOT EXISTS(SELECT FROM profile_photos WHERE user_id=u.id AND moderation_status='rejected')
 FOR SHARE OF u`,
        [row.user_id],
      );
      const result = classify(
        scores,
        Boolean(standing.rowCount),
        await setting("photos.safe", 90),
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
      if (result === "safe") await tellMember(client, row.user_id).catch(() => undefined);
    }
  } finally {
    await client.end();
  }
}
