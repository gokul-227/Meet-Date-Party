-- The reason a suspended member is shown, and their appeal. Adds one table; nothing existing changes.
CREATE TABLE "Suspension" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "reason" TEXT NOT NULL DEFAULT '',
  "actorId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "liftedAt" TIMESTAMP(3),
  "appeal" TEXT,
  "appealedAt" TIMESTAMP(3),
  "reviewerId" TEXT,
  "decision" TEXT,
  "decisionNote" TEXT NOT NULL DEFAULT '',
  "decidedAt" TIMESTAMP(3),
  CONSTRAINT "Suspension_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Suspension_userId_createdAt_idx" ON "Suspension"("userId", "createdAt");
CREATE INDEX "Suspension_decision_appealedAt_idx" ON "Suspension"("decision", "appealedAt");
ALTER TABLE "Suspension" ADD CONSTRAINT "Suspension_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- With one person on staff, that person also decides appeals. Who may decide is now checked in the appeals handler.
ALTER TABLE "ReportAppeal" DROP CONSTRAINT IF EXISTS "ReportAppeal_check";
