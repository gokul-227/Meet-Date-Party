// Sitemaps offer search engines only pages worth indexing; the pages themselves stay reachable.
import { afterAll, beforeAll, expect, it } from "vitest";
import { db } from "@/lib/db";
import { SITEMAP_MIN_DESCRIPTION, sitemapEventWhere, venueWhere } from "@/lib/sitemap";
import { isThinHub } from "@/lib/seo";
import { INDEX_MIN_ITEMS } from "@/lib/things-to-do";

const P = `smqtest${Date.now().toString(36)}`;
let ready = true;
let cityId = "";
let country = "";
let createdCountry = false;
const long = "A long evening of live music with local bands, food trucks and a late bar in the old hall by the river.";

beforeAll(async () => {
  try { await db.$queryRaw`SELECT 1`; } catch { ready = false; return; }
  const c = await db.country.findFirst({ select: { code: true } });
  if (c) country = c.code;
  else { country = "ZZ"; createdCountry = true; await db.country.create({ data: { code: "ZZ", name: `${P} country` } }); }
  cityId = (await db.city.create({ data: { slug: `${P}-city`, name: P, asciiName: P, countryCode: country, lat: 0, lng: 0, timezone: "Europe/Berlin" } })).id;
});

afterAll(async () => {
  if (!ready) return;
  await db.event.deleteMany({ where: { cityId } });
  await db.venue.deleteMany({ where: { cityId } });
  await db.city.delete({ where: { id: cityId } });
  if (createdCountry) await db.country.delete({ where: { code: country } });
  await db.$disconnect();
});

const venue = (name: string, extra: { address?: string; description?: string } = {}) =>
  db.venue.create({ data: { slug: `${P}-${name}`, name, category: "BAR", cityId, lat: 0, lng: 0, status: "ACTIVE", ...extra } });
const event = (name: string, extra: Record<string, unknown>) =>
  db.event.create({
    data: { slug: `${P}-${name}`, title: name, category: "concert", cityId, timezone: "Europe/Berlin", status: "PUBLISHED", visibility: "PUBLIC",
      startsAt: new Date(Date.now() + 86400000), description: long, ...extra },
  });

it("lists only future events at a venue with a useful description", async () => {
  if (!ready) return;
  expect(long.length).toBeGreaterThanOrEqual(SITEMAP_MIN_DESCRIPTION);
  const listed = await event("listed", { venueName: "Hall" });
  await event("short", { venueName: "Hall", description: "Concert." });
  await event("address-only", { address: "Main street 1" });
  await event("past", { venueName: "Hall", startsAt: new Date(Date.now() - 86400000) });
  const rows = await db.event.findMany({ where: { AND: [sitemapEventWhere(), { cityId }] }, select: { id: true } });
  expect(rows.map((r) => r.id)).toEqual([listed.id]);
});

it("lists only venues with an address, a description and an upcoming event", async () => {
  if (!ready) return;
  const full = await venue("full", { address: "Main street 1", description: "Corner bar with a small stage." });
  const bare = await venue("bare", { address: "Main street 2" });
  const quiet = await venue("quiet", { address: "Main street 3", description: "A bar with nothing on." });
  await event("at-full", { venueId: full.id });
  await event("at-bare", { venueId: bare.id });
  await event("at-quiet-past", { venueId: quiet.id, startsAt: new Date(Date.now() - 3 * 86400000) });
  const rows = await db.venue.findMany({ where: { AND: [venueWhere(), { cityId }] }, select: { id: true } });
  expect(rows.map((r) => r.id)).toEqual([full.id]);
});

it("keeps city and topic pages with fewer than five events out of search engines", () => {
  expect(INDEX_MIN_ITEMS).toBe(5);
  expect(isThinHub(4)).toBe(true);
  expect(isThinHub(5)).toBe(false);
});
