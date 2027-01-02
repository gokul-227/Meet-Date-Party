-- Owner decision of 2027-01-02: the Lemmy and The Conversation feeds start switched on. Only rows nobody has touched
-- since they were added (the note is still there, never fetched). Rollback: set "enabled" = false for the same keys.
SET LOCAL lock_timeout = '2s';
UPDATE "WebFeed" SET "enabled" = true, "lastError" = '', "updatedAt" = now()
WHERE "enabled" = false AND "lastFetchedAt" IS NULL AND "lastError" LIKE 'Off until the owner decides%'
  AND ("key" LIKE 'lemmy:lemmy.world:%' OR "key" LIKE 'rss:theconversation-%');
