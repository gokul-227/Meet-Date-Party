-- Staff console sign-in needs a fresh confirmation code; this records when the current session confirmed one.
-- Nullable with no default: a metadata-only change that takes no table rewrite, and old code simply ignores it.
-- Reverse: ALTER TABLE "Session" DROP COLUMN "staffVerifiedAt";
ALTER TABLE "Session" ADD COLUMN "staffVerifiedAt" TIMESTAMP(3);
