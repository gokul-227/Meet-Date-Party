ALTER TABLE "Report" ADD COLUMN "reviewerId" TEXT;
CREATE TABLE "ReportAppeal" (
  "reportId" TEXT PRIMARY KEY REFERENCES "Report"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "originalReviewerId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewerId" TEXT,
  "decision" TEXT,
  "decidedAt" TIMESTAMP(3),
  CHECK ("reviewerId" IS DISTINCT FROM "originalReviewerId")
);
CREATE INDEX "ReportAppeal_decision_createdAt_idx" ON "ReportAppeal" ("decision", "createdAt");
