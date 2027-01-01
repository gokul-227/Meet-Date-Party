-- Rollback after reverting readers: DROP VIEW "EventText";
-- Length of the written description, so sitemaps can leave out events with only a line of text.
CREATE VIEW "EventText" AS
SELECT id, char_length(btrim(description)) AS "descriptionLength" FROM "Event";
