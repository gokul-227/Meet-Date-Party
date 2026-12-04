-- Listing performance (thousands of events). Partial indexes match the public listing predicate exactly, so a
-- city's upcoming events are read in (startsAt, id) order without filtering the whole upcoming set; small cities no
-- longer scan every upcoming event worldwide. Partial indexes are SQL-only (like the gist/trgm indexes).
CREATE INDEX IF NOT EXISTS "Event_public_city_startsAt_idx"
  ON "Event" ("cityId", "startsAt", "id")
  WHERE "status" = 'PUBLISHED' AND "visibility" = 'PUBLIC' AND "isAdult" = false;

-- Venue and organizer pages list a venue's/organizer's events by date; these foreign keys had no index.
CREATE INDEX IF NOT EXISTS "Event_venueId_startsAt_idx" ON "Event" ("venueId", "startsAt");
CREATE INDEX IF NOT EXISTS "Event_organizerId_startsAt_idx" ON "Event" ("organizerId", "startsAt");

-- City pages and the venues listing: top-rated active, non-adult venues of a city.
CREATE INDEX IF NOT EXISTS "Venue_public_city_rating_idx"
  ON "Venue" ("cityId", "ratingCount" DESC, "name")
  WHERE "status" = 'ACTIVE' AND "adultOnly" = false;
