-- Reports are looked up by target (duplicate check on every new report, per-target counts and priority) and by
-- reporter (account deletion). Additive only: two indexes.
CREATE INDEX "Report_targetType_targetId_status_idx" ON "Report"("targetType", "targetId", "status");
CREATE INDEX "Report_reporterId_idx" ON "Report"("reporterId");
