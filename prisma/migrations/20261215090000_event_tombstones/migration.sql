-- Finished events deleted by the cleanup job: their URLs 301 to the city page (SEO).
CREATE TABLE "EventTombstone" (
    "slug" TEXT NOT NULL,
    "citySlug" TEXT NOT NULL,
    "deletedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EventTombstone_pkey" PRIMARY KEY ("slug")
);
CREATE INDEX "EventTombstone_deletedAt_idx" ON "EventTombstone"("deletedAt");
