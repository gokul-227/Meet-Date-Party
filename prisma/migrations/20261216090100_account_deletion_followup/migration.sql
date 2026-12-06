-- Account deletion follow-up (owner decisions 2026-12-06). Additive only.
ALTER TABLE "User" ADD COLUMN "suspendedBeforeDeletion" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "datingPurgePending" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Message" ADD COLUMN "deletedAt" TIMESTAMP(3);
