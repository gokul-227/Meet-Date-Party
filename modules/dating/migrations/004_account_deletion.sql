-- Account deletion with a 30-day grace period (SEC-009, owner decisions 2026-12-06). Additive: new nullable
-- columns; dob becomes nullable so a purge can erase it (the 18+ CHECK still applies to every non-null value).
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS deletion_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS deletion_scheduled_for timestamptz,
  ADD COLUMN IF NOT EXISTS purged_at timestamptz,
  ADD COLUMN IF NOT EXISTS status_before_deletion text;
ALTER TABLE users ALTER COLUMN dob DROP NOT NULL;
CREATE INDEX IF NOT EXISTS users_deletion_due ON users(deletion_scheduled_for) WHERE purged_at IS NULL;
-- Messages of a deleted sender are kept for the other person, blanked and shown as "Message deleted".
ALTER TABLE messages ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
