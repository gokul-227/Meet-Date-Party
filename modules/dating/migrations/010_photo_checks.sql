-- Rollback after stopping checks and reverting app: DROP TABLE photo_checks;
SET LOCAL lock_timeout = '1s';
CREATE TABLE photo_checks(
 photo_id uuid PRIMARY KEY REFERENCES profile_photos ON DELETE CASCADE,
 result text NOT NULL, scores jsonb, model text NOT NULL
);
