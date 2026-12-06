-- Self-service account deletion with a 30-day grace period (SEC-003). Additive only.
ALTER TABLE "User" ADD COLUMN "deletionRequestedAt" TIMESTAMP(3),
ADD COLUMN "deletionScheduledFor" TIMESTAMP(3),
ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE INDEX "User_deletionScheduledFor_idx" ON "User"("deletionScheduledFor");
