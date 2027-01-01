-- EventSchedule was a view that computed the end of every event, and read the server's whole time zone list, on each
-- query. It is now a small indexed table with the same name and columns, kept up to date by a trigger on "Event".
-- Rollback: drop the trigger, both functions and the table, then recreate the view from 20270101010000_event_schedule.
DROP VIEW "EventSchedule";

CREATE TABLE "EventSchedule" (
  "id" TEXT NOT NULL,
  "effectiveEnd" TIMESTAMP(3) NOT NULL,
  "longRunning" BOOLEAN NOT NULL,
  CONSTRAINT "EventSchedule_pkey" PRIMARY KEY ("id")
);

-- Prisma DateTime is a UTC timestamp without time zone. An unknown zone name falls back to UTC, like safeTimezone.
CREATE FUNCTION event_effective_end(starts timestamp, ends timestamp, zone text, tags text[], source text)
RETURNS timestamp LANGUAGE plpgsql STABLE AS $$
DECLARE local_start timestamp; z text := zone;
BEGIN
  IF ends IS NOT NULL THEN RETURN ends; END IF;
  BEGIN
    local_start := (starts AT TIME ZONE 'UTC') AT TIME ZONE z;
  EXCEPTION WHEN invalid_parameter_value THEN
    z := 'UTC';
    local_start := starts;
  END;
  IF 'all-day' = ANY(tags) OR (source IS NOT NULL AND local_start::time = time '00:00') THEN
    RETURN ((local_start::date + 1)::timestamp AT TIME ZONE z) AT TIME ZONE 'UTC';
  END IF;
  RETURN starts + interval '6 hours';
END $$;

INSERT INTO "EventSchedule" ("id", "effectiveEnd", "longRunning")
SELECT "id", event_effective_end("startsAt", "endsAt", "timezone", "tags", "sourceKey"),
  coalesce("endsAt" > "startsAt" + interval '14 days', false)
FROM "Event";

CREATE INDEX "EventSchedule_effectiveEnd_idx" ON "EventSchedule"("effectiveEnd");
ALTER TABLE "EventSchedule" ADD CONSTRAINT "EventSchedule_id_fkey"
  FOREIGN KEY ("id") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE FUNCTION event_schedule_sync() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "EventSchedule" ("id", "effectiveEnd", "longRunning")
  VALUES (NEW."id", event_effective_end(NEW."startsAt", NEW."endsAt", NEW."timezone", NEW."tags", NEW."sourceKey"),
    coalesce(NEW."endsAt" > NEW."startsAt" + interval '14 days', false))
  ON CONFLICT ("id") DO UPDATE SET "effectiveEnd" = EXCLUDED."effectiveEnd", "longRunning" = EXCLUDED."longRunning"
  WHERE ("EventSchedule"."effectiveEnd", "EventSchedule"."longRunning") IS DISTINCT FROM (EXCLUDED."effectiveEnd", EXCLUDED."longRunning");
  RETURN NULL;
END $$;
CREATE TRIGGER event_schedule_sync AFTER INSERT OR UPDATE OF "startsAt", "endsAt", "timezone", "tags", "sourceKey" ON "Event"
  FOR EACH ROW EXECUTE FUNCTION event_schedule_sync();
ANALYZE "EventSchedule";
