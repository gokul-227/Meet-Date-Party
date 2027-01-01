-- Calendars that members connect themselves. Additive. Reverse: ALTER TABLE "DataSource" DROP COLUMN "ownerId", DROP COLUMN "organizerId", DROP COLUMN "pausedByOwner";
SET LOCAL lock_timeout = '2s';
ALTER TABLE "DataSource" ADD COLUMN "ownerId" TEXT, ADD COLUMN "organizerId" TEXT, ADD COLUMN "pausedByOwner" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "DataSource_ownerId_idx" ON "DataSource"("ownerId");
ALTER TABLE "DataSource" ADD CONSTRAINT "DataSource_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DataSource" ADD CONSTRAINT "DataSource_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "Organizer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
