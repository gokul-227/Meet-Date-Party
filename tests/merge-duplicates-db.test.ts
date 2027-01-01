// Integration test against the local DB: merging duplicates keeps everything members added to the hidden record.
import { afterAll, beforeAll, expect, it } from "vitest";
import { mergeDuplicate, mergeExactDuplicates, mergeSwitchedOffSources } from "@/lib/aggregation/merge";
import { db } from "@/lib/db";
import { persist } from "@/lib/aggregation/persist";
import { normalizedSchema } from "@/lib/aggregation/types";

const P = `mrg${Date.now().toString(36)}`;
let ready = false;
let cityId = "";
let createdCountry = "";
const users: string[] = [];
const venues: string[] = [];
const events: string[] = [];
const candidates: string[] = [];

beforeAll(async () => {
  try {
    await db.$queryRaw`SELECT 1`;
    ready = true;
  } catch (e) {
    console.warn("merge-duplicates-db: database unavailable, skipping", (e as Error).message.slice(0, 200));
    return;
  }
  // CI starts from an empty database, so the test brings its own city.
  let country = (await db.country.findFirst({ select: { code: true } }))?.code;
  if (!country) {
    country = createdCountry = "XM";
    await db.country.create({ data: { code: "XM", name: `${P} test country` } });
  }
  const city = await db.city.create({ data: { slug: `${P}-city`, name: `${P} City`, asciiName: `${P} City`, countryCode: country, lat: 52.52, lng: 13.405, timezone: "Europe/Berlin" } });
  cityId = city.id;
  for (const n of ["a", "b"])
    users.push((await db.user.create({ data: { email: `${P}${n}@example.test`, username: `${P}${n}`, name: n, ageConfirmedAt: new Date() } })).id);
  for (const n of ["keep", "drop"]) {
    venues.push((await db.venue.create({ data: { slug: `${P}-${n}`, name: `${P} ${n}`, category: "BAR", cityId: city.id, lat: city.lat, lng: city.lng } })).id);
    events.push((await db.event.create({ data: { slug: `${P}-e-${n}`, title: `${P} ${n}`, category: "concerts", timezone: "Europe/Berlin", cityId: city.id, startsAt: new Date(Date.now() + 864e5), status: "PUBLISHED" } })).id);
  }
});

afterAll(async () => {
  if (!ready) return;
  await db.duplicateCandidate.deleteMany({ where: { id: { in: candidates } } });
  await db.post.deleteMany({ where: { authorId: { in: users } } });
  await db.event.deleteMany({ where: { id: { in: events } } });
  await db.venue.deleteMany({ where: { id: { in: venues } } });
  await db.user.deleteMany({ where: { id: { in: users } } });
  if (cityId) await db.city.delete({ where: { id: cityId } });
  if (createdCountry) await db.country.delete({ where: { code: createdCountry } });
  await db.$disconnect();
});

const merge = async (entityType: string, [primaryId, duplicateId]: string[]) => {
  const c = await db.duplicateCandidate.create({ data: { entityType, primaryId, duplicateId, score: 0.9 } });
  candidates.push(c.id);
  return mergeDuplicate(c.id);
};

it("moves venue reviews, keeps one per person and updates the rating", async () => {
  if (!ready) return;
  const [keep, drop] = venues;
  await db.venueReview.createMany({ data: [
    { venueId: keep, userId: users[0], rating: 4, body: "first" },
    { venueId: drop, userId: users[0], rating: 1, body: "same person" },
    { venueId: drop, userId: users[1], rating: 2, body: "other person" },
  ] });
  expect((await merge("VENUE", venues)).moved.reviews).toBe(1);
  const reviews = await db.venueReview.findMany({ where: { venueId: keep }, orderBy: { rating: "asc" } });
  expect(reviews.map((r) => r.body)).toEqual(["other person", "first"]);
  expect(await db.venue.findUnique({ where: { id: keep }, select: { ratingAvg: true, ratingCount: true } })).toEqual({ ratingAvg: 3, ratingCount: 2 });
  expect((await db.venue.findUniqueOrThrow({ where: { id: drop } })).status).toBe("HIDDEN");
});

it("moves event posts, invitations and RSVPs", async () => {
  if (!ready) return;
  const [keep, drop] = events;
  await db.post.create({ data: { authorId: users[0], eventId: drop, body: P, preview: P, consentConfirmed: true } });
  await db.eventInvite.createMany({ data: [
    { eventId: keep, userId: users[0], invitedBy: users[1] },
    { eventId: drop, userId: users[0], invitedBy: users[1] },
    { eventId: drop, userId: users[1], invitedBy: users[0] },
  ] });
  await db.eventRsvp.create({ data: { eventId: drop, userId: users[1], status: "GOING", ticketCode: P } });
  expect((await merge("EVENT", events)).moved).toMatchObject({ posts: 1, invites: 1, rsvps: 1 });
  expect(await db.post.count({ where: { eventId: keep } })).toBe(1);
  expect(await db.eventInvite.count({ where: { eventId: keep } })).toBe(2);
  expect((await db.event.findUniqueOrThrow({ where: { id: drop } })).status).toBe("REJECTED");
});

it("merges what one source lists twice, leaves other events alone, and brings a copy back when its date moves", async () => {
  if (!ready) return;
  const source = await db.dataSource.create({ data: { key: P, name: P, connector: "test", entity: "EVENT" } });
  const at = new Date(Math.floor(Date.now() / 1000) * 1000 + 3 * 864e5);
  const ctx = { sourceId: source.id, sourceKey: P, attribution: "", cityCache: new Map() };
  const add = async (externalId: string, title: string, startsAt: Date, venueName = "Town hall") =>
    (await persist(ctx, normalizedSchema.parse({
      kind: "EVENT", externalId, title, startsAt, venueName, citySlug: `${P}-city`, lat: 52.52, lng: 13.405, category: "concert",
      description: "", genres: [], tags: [], endsAt: null, address: "", priceMinCents: null, priceMaxCents: null, isFree: false,
      ticketUrl: "", externalUrl: "", imageUrl: "", recurrence: "", isAdult: false,
    }))).entityId;
  const status = async (id: string) => (await db.event.findUniqueOrThrow({ where: { id } })).status;
  try {
    const first = await add("1", `${P} show`, at);
    const copy = await add("2", `${P} SHOW`, at);
    const later = await add("3", `${P} show`, new Date(+at + 36e5));
    const nowhere = [await add("4", `${P} walk`, at, ""), await add("5", `${P} walk`, at, "")];
    await db.savedItem.create({ data: { userId: users[0], targetType: "EVENT", targetId: copy } });
    const merged = await mergeExactDuplicates(P);
    expect([await status(first), await status(copy), await status(later)]).toEqual(["PUBLISHED", "REJECTED", "PUBLISHED"]);
    expect(await db.savedItem.count({ where: { userId: users[0], targetId: first } })).toBe(1);
    expect(merged).toBeGreaterThanOrEqual(1);
    // Without a named place nobody can tell whether two listings are the same event.
    for (const id of nowhere) expect(await status(id)).toBe("PUBLISHED");
    expect(await mergeExactDuplicates(P)).toBe(0);
    await add("2", `${P} SHOW`, new Date(+at + 864e5));
    expect(await status(copy)).toBe("PUBLISHED");
    // A source that is switched off never imports again; the regular clean-up merges its copies.
    const again = await add("6", `${P} show`, at);
    await db.dataSource.update({ where: { id: source.id }, data: { enabled: false } });
    await mergeSwitchedOffSources();
    expect([await status(first), await status(again)]).toEqual(["PUBLISHED", "REJECTED"]);
  } finally {
    const mine = (await db.event.findMany({ where: { sourceKey: P }, select: { id: true } })).map((e) => e.id);
    await db.duplicateCandidate.deleteMany({ where: { duplicateId: { in: mine } } });
    await db.event.deleteMany({ where: { id: { in: mine } } });
    await db.venue.deleteMany({ where: { sourceKey: P } });
    await db.dataSource.delete({ where: { id: source.id } });
  }
});
