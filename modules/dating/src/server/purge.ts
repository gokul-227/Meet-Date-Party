// Dating account deletion (SEC-009; owner decisions 2026-12-06).
//
//   request  -> status='deleted' (every query filters on status='active', so the profile, likes and matches
//               disappear at once), sessions revoked, deletion due in 30 days. The previous status is remembered.
//   restore  -> during the grace period, from the shared account (POST /api/v1/unified/restore). A moderation
//               suspension set meanwhile is never lifted.
//   purge    -> live Stripe subscriptions cancelled (customer kept), photos (rows + files), likes, passes, blocks,
//               preferences, interests, notifications, receipts, verification records and sessions deleted; DOB,
//               gender, orientation, prompts, bio and location erased; messages they sent are kept for the other
//               person but blanked and marked deleted_at ("Message deleted"). The users/profiles rows stay as an
//               anonymous "Deleted user" tombstone so conversations and anonymised reports keep their references.
//   The main app's account purge marks linked dating users due at once (src/lib/account/dating.ts).
//   sweepDueDeletions runs hourly (main.ts); a failed purge stays due and is retried on the next sweep.
import { unlink } from "node:fs/promises";
import { query, transaction } from "./db.ts";
import { billingProvider, type BillingProvider } from "./billing.ts";

export const GRACE_DAYS = 30;
const safeKey = (k: string) => /^[A-Za-z0-9._-]+$/.test(k);

export async function requestDatingDeletion(id: string) {
  return transaction(async (q) => {
    const row = (
      await q(
        `UPDATE users SET status_before_deletion=CASE WHEN deletion_requested_at IS NULL THEN status ELSE status_before_deletion END,
           status='deleted',deletion_requested_at=COALESCE(deletion_requested_at,now()),
           deletion_scheduled_for=COALESCE(deletion_scheduled_for,now()+make_interval(days=>$2))
         WHERE id=$1 AND purged_at IS NULL RETURNING deletion_scheduled_for`,
        [id, GRACE_DAYS],
      )
    ).rows[0];
    await q("UPDATE profiles SET visible=false WHERE user_id=$1", [id]);
    await q("DELETE FROM user_sessions WHERE user_id=$1", [id]);
    await q("DELETE FROM auth_tokens WHERE user_id=$1", [id]);
    await q("INSERT INTO audit_events(actor_id,action,target_id) VALUES($1,'account.delete.request',$1)", [id]);
    return { scheduledFor: row?.deletion_scheduled_for as Date | undefined };
  });
}

/** Restores a pending deletion. Returns false when nothing is pending or the grace period is over. */
export async function restoreDatingAccount(id: string) {
  return transaction(async (q) => {
    const u = (
      await q(
        "SELECT status,status_before_deletion FROM users WHERE id=$1 AND deletion_requested_at IS NOT NULL AND purged_at IS NULL AND deletion_scheduled_for>now() FOR UPDATE",
        [id],
      )
    ).rows[0];
    if (!u) return false;
    // Only undo our own 'deleted' status; a moderation decision taken meanwhile stays.
    const status = u.status === "deleted" ? u.status_before_deletion || "active" : u.status;
    await q(
      "UPDATE users SET status=$2,status_before_deletion=NULL,deletion_requested_at=NULL,deletion_scheduled_for=NULL WHERE id=$1",
      [id, status],
    );
    await q("UPDATE profiles SET visible=true WHERE user_id=$1 AND complete", [id]);
    await q("INSERT INTO audit_events(actor_id,action,target_id) VALUES($1,'account.delete.cancel',$1)", [id]);
    return true;
  });
}

export async function purgeDatingUser(id: string, billing: () => BillingProvider = billingProvider) {
  const live = (
    await query(
      "SELECT provider_id FROM subscriptions WHERE user_id=$1 AND provider_id IS NOT NULL AND status IN ('active','trialing','past_due','incomplete','unpaid')",
      [id],
    )
  ).rows.map((r: { provider_id: string }) => r.provider_id);
  if (live.length) {
    const provider = billing(); // throws BillingUnavailableError when Stripe is not configured: retried later
    for (const pid of live) await provider.cancelSubscription(pid);
  }
  const keys = await transaction(async (q) => {
    const photos = (await q("DELETE FROM profile_photos WHERE user_id=$1 RETURNING storage_key", [id])).rows.map(
      (r: { storage_key: string }) => r.storage_key,
    );
    if (live.length) await q("UPDATE subscriptions SET status='canceled' WHERE user_id=$1 AND provider_id=ANY($2)", [id, live]);
    await q("UPDATE messages SET body=' ',deleted_at=now() WHERE sender_id=$1 AND deleted_at IS NULL", [id]);
    for (const sql of [
      "DELETE FROM likes WHERE actor_id=$1 OR target_id=$1",
      "DELETE FROM passes WHERE actor_id=$1 OR target_id=$1",
      "DELETE FROM blocks WHERE actor_id=$1 OR target_id=$1",
      "DELETE FROM message_receipts WHERE user_id=$1",
      "DELETE FROM held_messages WHERE sender_id=$1",
      "DELETE FROM notifications WHERE user_id=$1",
      "DELETE FROM user_sessions WHERE user_id=$1",
      "DELETE FROM auth_tokens WHERE user_id=$1",
      "DELETE FROM discovery_preferences WHERE user_id=$1",
      "DELETE FROM user_interests WHERE user_id=$1",
      "DELETE FROM verification_records WHERE user_id=$1",
      "DELETE FROM identity_links WHERE dating_user_id=$1",
      "UPDATE matches SET status='deleted',ended_at=COALESCE(ended_at,now()) WHERE $1 IN(user_a,user_b) AND status='active'",
      `UPDATE profiles SET name='Deleted user',bio='',city='',latitude=NULL,longitude=NULL,location_consent=false,interests='{}',
         attributes='{}',gender='nonbinary',gender_identity=NULL,pronouns=NULL,orientation=NULL,orientation_visible=false,
         intention=NULL,prompts='[]',visible=false,verified=false,complete=false WHERE user_id=$1`,
      `UPDATE users SET status='deleted',email=id::text||'@deleted.invalid',password_hash='',dob=NULL,
         deletion_scheduled_for=NULL,purged_at=now() WHERE id=$1`,
      "INSERT INTO audit_events(actor_id,action,target_id) VALUES(NULL,'account.purge',$1)",
    ])
      await q(sql, [id]);
    return photos as string[];
  });
  for (const k of keys) if (safeKey(k)) await unlink(".data/media/" + k).catch(() => {});
  return { photos: keys.length, subscriptionsCancelled: live.length };
}

/** Purges accounts whose grace period is over, plus legacy soft-deleted rows. Failures stay due (retry). */
export async function sweepDueDeletions(limit = 50, billing?: () => BillingProvider) {
  const ids = (
    await query(
      `SELECT id FROM users WHERE purged_at IS NULL AND (deletion_scheduled_for<=now()
         OR (status='deleted' AND deletion_requested_at IS NULL)) ORDER BY deletion_scheduled_for NULLS FIRST LIMIT $1`,
      [limit],
    )
  ).rows.map((r: { id: string }) => r.id);
  let purged = 0;
  for (const id of ids) {
    try {
      await purgeDatingUser(id, billing);
      purged++;
    } catch (e) {
      console.error("dating purge failed, will retry", id, (e as Error).message);
    }
  }
  return { due: ids.length, purged };
}
