CREATE TABLE "CalendarFeed" (
  "userId" TEXT PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "tokenHash" TEXT NOT NULL UNIQUE
);
ALTER TABLE "Event" ADD COLUMN "calendarSequence" INTEGER NOT NULL DEFAULT 0;
CREATE FUNCTION advance_calendar_sequence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW."calendarSequence" := OLD."calendarSequence" + 1;
  RETURN NEW;
END;
$$;
CREATE TRIGGER event_calendar_revision BEFORE UPDATE ON "Event"
FOR EACH ROW EXECUTE FUNCTION advance_calendar_sequence();
