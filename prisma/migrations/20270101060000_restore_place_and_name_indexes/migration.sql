-- 20261206165431 dropped these by accident: every "nearby" lookup and name search read the whole table.
CREATE INDEX IF NOT EXISTS "City_geog_gist" ON "City" USING GIST ("geog");
CREATE INDEX IF NOT EXISTS "Venue_geog_gist" ON "Venue" USING GIST ("geog");
CREATE INDEX IF NOT EXISTS "Event_geog_gist" ON "Event" USING GIST ("geog");
CREATE INDEX IF NOT EXISTS "City_name_trgm" ON "City" USING GIN ("asciiName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Venue_name_trgm" ON "Venue" USING GIN ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Event_title_trgm" ON "Event" USING GIN ("title" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Community_name_trgm" ON "Community" USING GIN ("name" gin_trgm_ops);

-- Compiling the short queries of a page took longer than running them.
DO $$ BEGIN EXECUTE format('ALTER DATABASE %I SET jit = off', current_database()); END $$;
