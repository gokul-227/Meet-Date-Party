-- The data-retention clean-up (src/lib/retention.ts) selects audit entries and notifications by age. Additive only.
CREATE INDEX "Notification_createdAt_idx" ON "Notification"("createdAt");
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
