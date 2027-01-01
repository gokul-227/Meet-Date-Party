// The EventSchedule table (kept by a trigger on Event) must agree with effectiveEnd/longRunning in src/lib/all-day.ts, which cards and JSON-LD use.
import { afterAll, beforeAll, expect, it } from "vitest";
import { db } from "@/lib/db";
import { effectiveEnd, longRunning } from "@/lib/all-day";
import { upcomingPublicEventWhere } from "@/lib/sitemap";

const P = `schtest${Date.now().toString(36)}`;
let ready = true;
let cityId = "";
let country = "";
let createdCountry = false;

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
  await db.city.delete({ where: { id: cityId } });
  if (createdCountry) await db.country.delete({ where: { code: country } });
  await db.$disconnect();
});

const cases = [
  { name: "timed", startsAt: new Date("2026-03-28T19:00Z"), endsAt: null, timezone: "Europe/Berlin", tags: [], sourceKey: null },
  { name: "tagged all day across DST", startsAt: new Date("2026-03-28T23:00Z"), endsAt: null, timezone: "Europe/Berlin", tags: ["all-day"], sourceKey: null },
  { name: "imported local midnight", startsAt: new Date("2026-06-01T04:00Z"), endsAt: null, timezone: "America/New_York", tags: [], sourceKey: "ical" },
  { name: "unknown zone", startsAt: new Date("2026-06-01T00:00Z"), endsAt: null, timezone: "Not/AZone", tags: ["all-day"], sourceKey: null },
  { name: "long running", startsAt: new Date("2026-06-01T10:00Z"), endsAt: new Date("2026-07-01T10:00Z"), timezone: "Europe/Berlin", tags: [], sourceKey: null },
];

it("matches the application rules for every kind of schedule", async () => {
  if (!ready) return;
  for (const [i, c] of cases.entries()) {
    const { name, ...e } = c;
    const row = await db.event.create({
      data: { ...e, slug: `${P}-${i}`, title: name, category: "concert", cityId },
      select: { schedule: true },
    });
    expect(row.schedule, name).toEqual({ id: expect.any(String), effectiveEnd: effectiveEnd(e), longRunning: longRunning(e) });
  }
});

it("keeps an event without an end listed for six hours after it starts", async () => {
  if (!ready) return;
  const startsAt = new Date(Date.now() - 2 * 3600000);
  const e = await db.event.create({
    data: { slug: `${P}-live`, title: "Started", description: "A description", venueName: "Club", category: "concert", cityId, startsAt, timezone: "Europe/Berlin", status: "PUBLISHED", visibility: "PUBLIC" },
  });
  const listed = (now: Date) => db.event.count({ where: { AND: [upcomingPublicEventWhere(now), { id: e.id }] } });
  expect(await listed(new Date())).toBe(1);
  expect(await listed(new Date(+startsAt + 6 * 3600000 + 1000))).toBe(0);
});

it("follows an event when its dates change, and leaves with it", async () => {
  if (!ready) return;
  const startsAt = new Date("2026-06-01T10:00Z");
  const e = await db.event.create({ data: { slug: `${P}-moves`, title: "Moves", category: "concert", cityId, timezone: "Europe/Berlin", startsAt } });
  const end = async () => (await db.eventSchedule.findUnique({ where: { id: e.id } }))?.effectiveEnd;
  expect(await end()).toEqual(new Date("2026-06-01T16:00Z"));
  await db.event.update({ where: { id: e.id }, data: { endsAt: new Date("2026-06-20T10:00Z") } });
  expect(await db.eventSchedule.findUnique({ where: { id: e.id } })).toMatchObject({ effectiveEnd: new Date("2026-06-20T10:00Z"), longRunning: true });
  await db.event.delete({ where: { id: e.id } });
  expect(await end()).toBeUndefined();
});
