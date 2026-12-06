-- SEC-004: real 18+ flag on posts. Additive only: new column with a default, backfill, index.
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "explicit" BOOLEAN NOT NULL DEFAULT false;

-- Backfill from the legacy server-controlled preview prefix "[18+]" (kept for compatibility).
UPDATE "Post" SET "explicit" = true WHERE ltrim("preview") LIKE '[18+]%' AND "explicit" = false;

CREATE INDEX IF NOT EXISTS "Post_authorId_explicit_idx" ON "Post"("authorId", "explicit");
