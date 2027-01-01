import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

// Replays CREATE/DROP INDEX over all migrations. A generated migration once dropped these without anyone noticing.
it("keeps the location and name search indexes", () => {
  const live = new Set<string>();
  for (const dir of readdirSync("prisma/migrations", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
    const sql = readFileSync(`prisma/migrations/${dir}/migration.sql`, "utf8").replace(/^--.*$/gm, "");
    for (const [, verb, name] of sql.matchAll(/\b(CREATE|DROP) (?:UNIQUE )?INDEX (?:CONCURRENTLY )?(?:IF (?:NOT )?EXISTS )?"([^"]+)"/g))
      if (verb === "CREATE") live.add(name!);
      else live.delete(name!);
  }
  const wanted = ["City_geog_gist", "Venue_geog_gist", "Event_geog_gist", "City_name_trgm", "Venue_name_trgm", "Event_title_trgm", "Community_name_trgm"];
  expect(wanted.filter((name) => !live.has(name))).toEqual([]);
  const schema = readFileSync("prisma/schema.prisma", "utf8");
  expect(wanted.filter((name) => !schema.includes(`map: "${name}"`))).toEqual([]);
});
