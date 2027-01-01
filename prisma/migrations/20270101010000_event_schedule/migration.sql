-- Rollback after reverting readers: DROP VIEW "EventSchedule";
-- Prisma DateTime is a UTC timestamp without time zone. An unknown zone name falls back to UTC, like safeTimezone.
CREATE VIEW "EventSchedule" AS
SELECT id, coalesce("endsAt", CASE
  WHEN 'all-day' = ANY(tags) OR ("sourceKey" IS NOT NULL AND local_start::time = time '00:00')
    THEN ((local_start::date + 1)::timestamp AT TIME ZONE zone) AT TIME ZONE 'UTC'
  ELSE "startsAt" + interval '6 hours' END) AS "effectiveEnd",
  coalesce("endsAt" > "startsAt" + interval '14 days', false) AS "longRunning"
FROM (SELECT id, "startsAt", "endsAt", tags, "sourceKey", zone,
    ("startsAt" AT TIME ZONE 'UTC') AT TIME ZONE zone AS local_start
  FROM (SELECT ev.*, CASE WHEN ev.timezone IN (SELECT name FROM pg_timezone_names) THEN ev.timezone ELSE 'UTC' END AS zone
    FROM "Event" ev) z) e;
