CREATE TABLE "EventExclusion" (
  "eventId" TEXT NOT NULL REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "day" DATE NOT NULL,
  PRIMARY KEY ("eventId", "day")
);
