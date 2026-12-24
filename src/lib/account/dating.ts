// Main-app access to the dating database (DATING_DATABASE_URL) for account deletion and export (SEC-003/SEC-009).
// The dating module owns its photo files, so the main app only hides/marks rows here; the dating service's own
// purge sweep (modules/dating/src/server/purge.ts) deletes files and rows for users marked status='deleted'.
import pg from "pg";

let pool: pg.Pool | undefined;
function datingPool() {
  const url = process.env.DATING_DATABASE_URL;
  if (!url) return null;
  return (pool ??= new pg.Pool({ connectionString: url, max: 2 }));
}
export async function closeDatingPool() {
  await pool?.end();
  pool = undefined;
}

/** Linked dating user id, or null when unified identity/dating DB is not configured or not linked. */
async function datingUserId(foUserId: string): Promise<string | null> {
  const p = datingPool();
  if (!p) return null;
  try {
    const r = await p.query("SELECT dating_user_id FROM identity_links WHERE fo_user_id=$1", [foUserId]);
    return r.rows[0]?.dating_user_id ?? null;
  } catch (e) {
    if ((e as { code?: string }).code === "42P01") return null; // dating schema missing (fresh/local DB)
    throw e; // unreachable DB etc.: the caller retries later
  }
}

/** Hide the dating profile immediately (deletion requested). */
export async function hideDatingProfile(foUserId: string) {
  const id = await datingUserId(foUserId);
  if (!id) return false;
  const p = datingPool()!;
  await p.query("UPDATE profiles SET visible=false WHERE user_id=$1", [id]);
  await p.query("DELETE FROM user_sessions WHERE user_id=$1", [id]);
  return true;
}

/**
 * Mark the dating account for the dating service's purge sweep (due at once: the main-app grace period is over);
 * personal profile fields are cleared now. The sweep cancels Stripe subscriptions, deletes photos and blanks messages.
 */
export async function markDatingDeleted(foUserId: string) {
  // The under-18 lock names only this account; it has no use once the account is gone.
  await datingPool()?.query("DELETE FROM age_gate_locks WHERE fo_user_id=$1", [foUserId]).catch((e) => {
    if ((e as { code?: string }).code !== "42P01") throw e;
  });
  const id = await datingUserId(foUserId);
  if (!id) return false;
  const p = datingPool()!;
  const c = await p.connect();
  try {
    await c.query("BEGIN");
    await c.query(
      "UPDATE users SET status='deleted',deletion_requested_at=COALESCE(deletion_requested_at,now()),deletion_scheduled_for=now() WHERE id=$1 AND purged_at IS NULL",
      [id],
    );
    await c.query(
      "UPDATE profiles SET name='Deleted user',bio='',interests='{}',attributes='{}',latitude=NULL,longitude=NULL,complete=false,visible=false WHERE user_id=$1",
      [id],
    );
    await c.query("DELETE FROM user_sessions WHERE user_id=$1", [id]);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
  return true;
}

/** The user's dating data for the JSON export (null when there is no linked dating account). */
export async function exportDating(foUserId: string) {
  const id = await datingUserId(foUserId);
  if (!id) return null;
  const p = datingPool()!;
  const rows = async (sql: string) => (await p.query(sql, [id]).catch(() => ({ rows: [] }))).rows;
  return {
    account: (await rows("SELECT id,dob,status,created_at FROM users WHERE id=$1"))[0] ?? null,
    profile: (await rows("SELECT * FROM profiles WHERE user_id=$1"))[0] ?? null,
    preferences: (await rows("SELECT * FROM discovery_preferences WHERE user_id=$1"))[0] ?? null,
    photos: await rows("SELECT id,position,moderation_status,created_at FROM profile_photos WHERE user_id=$1 ORDER BY position"),
    likesSent: await rows("SELECT target_id,kind,target_kind,target_ref,comment,created_at FROM likes WHERE actor_id=$1"),
    passes: await rows("SELECT target_id,created_at FROM passes WHERE actor_id=$1"),
    matches: await rows("SELECT id,status,created_at,ended_at FROM matches WHERE $1 IN (user_a,user_b)"),
    messagesSent: await rows("SELECT id,conversation_id,body,created_at FROM messages WHERE sender_id=$1 ORDER BY created_at"),
    blocks: await rows("SELECT target_id,created_at FROM blocks WHERE actor_id=$1"),
    reportsFiled: await rows("SELECT id,target_id,reason,status,created_at FROM reports WHERE reporter_id=$1"),
    subscriptions: await rows("SELECT id,plan,status,expires_at,created_at FROM subscriptions WHERE user_id=$1"),
  };
}

/**
 * Under-18 dating lock (owner decision OD-1). `null` when the dating database is not configured or has no lock table
 * yet; otherwise when the lock was set, or false when there is none.
 */
export async function datingAgeLock(foUserId: string): Promise<Date | false | null> {
  const p = datingPool();
  if (!p) return null;
  try {
    const r = await p.query("SELECT created_at FROM age_gate_locks WHERE fo_user_id=$1", [foUserId]);
    return r.rows[0] ? new Date(r.rows[0].created_at) : false;
  } catch (e) {
    if ((e as { code?: string }).code === "42P01") return null;
    throw e;
  }
}

/** Lift the under-18 lock after staff review. True when a lock was removed. */
export async function liftDatingAgeLock(foUserId: string) {
  const p = datingPool();
  if (!p) return false;
  return ((await p.query("DELETE FROM age_gate_locks WHERE fo_user_id=$1", [foUserId])).rowCount ?? 0) > 0;
}
