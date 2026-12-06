-- Unified blocks (owner decision 2026-12-06): a block in the social app or in dating applies in both. The main
-- database's "UserBlock" table is the source of truth for pairs of linked accounts; dating mirrors it into `blocks`.
-- Additive: shared_synced_at is set once a row is known to exist in "UserBlock". A row that was synced and is no
-- longer in "UserBlock" was unblocked in the social app and is removed. Rows with NULL (every block made before
-- this migration) are pushed up on the first sync, so existing dating blocks are backfilled, never dropped.
ALTER TABLE blocks ADD COLUMN IF NOT EXISTS shared_synced_at timestamptz;
CREATE INDEX IF NOT EXISTS blocks_target ON blocks(target_id);
