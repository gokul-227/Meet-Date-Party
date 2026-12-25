-- Age gate lock (owner decision OD-1, 2026-12-24): a birth date that makes the person 13-17 locks dating for that
-- shared account, so a minor cannot simply retry with an older date. Only the account id and the time are kept
-- (no birth date). Staff (MODERATOR and up) can lift the lock from the admin console after review; that is audited
-- in the main app's audit log. Additive.
CREATE TABLE IF NOT EXISTS age_gate_locks(
  fo_user_id text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
