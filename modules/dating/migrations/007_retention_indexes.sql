-- Data retention (owner decision 2026-12-25, src/server/retention.ts) deletes old notifications, handled reports,
-- moderation records and staff audit events by age. Indexes on the age columns keep the daily sweep cheap. Additive.
CREATE INDEX IF NOT EXISTS notifications_created ON notifications(created_at);
CREATE INDEX IF NOT EXISTS audit_events_created ON audit_events(created_at);
CREATE INDEX IF NOT EXISTS moderation_actions_created ON moderation_actions(created_at);
CREATE INDEX IF NOT EXISTS reports_status_created ON reports(status,created_at);
