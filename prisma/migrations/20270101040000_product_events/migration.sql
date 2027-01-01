-- Product analytics events (docs/analytics/EVENTS.md). Additive only: a new table that old code never reads.
-- Reverse: DROP TABLE "ProductEvent";
CREATE TABLE "ProductEvent" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "userId" TEXT,
    "props" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProductEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ProductEvent_props_small" CHECK (jsonb_typeof("props") = 'object' AND length("props"::text) <= 512)
);
CREATE INDEX "ProductEvent_createdAt_name_idx" ON "ProductEvent"("createdAt", "name");
CREATE INDEX "ProductEvent_userId_name_createdAt_idx" ON "ProductEvent"("userId", "name", "createdAt");
ALTER TABLE "ProductEvent" ADD CONSTRAINT "ProductEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- People who reached these steps before the events existed, dated when it happened, so Growth does not
-- undercount earlier members: first RSVP (going/interested) and first saved profile.
INSERT INTO "ProductEvent" ("id", "name", "userId", "props", "createdAt")
SELECT DISTINCT ON (r."userId") 'bf_' || md5(random()::text || r."id"), 'first_value_reached', r."userId", '{"value": "rsvp"}'::jsonb, r."createdAt"
FROM "EventRsvp" r WHERE r."status" IN ('GOING', 'INTERESTED')
ORDER BY r."userId", r."createdAt";
INSERT INTO "ProductEvent" ("id", "name", "userId", "props", "createdAt")
SELECT 'bf_' || md5(random()::text || p."id"), 'onboarding_completed', p."userId", '{}'::jsonb, p."createdAt"
FROM "UserProfile" p;
