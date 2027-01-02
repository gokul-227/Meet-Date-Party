// DB-backed integration test for the events and venues handlers. Creates uniquely prefixed rows and removes them.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
import type { User } from "@prisma/client";
import { ZodError } from "zod";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { calendarFeed } from "@/lib/discovery/handlers/calendar-feed";
import { eventsHandler } from "@/lib/discovery/handlers/events";
import { venuesHandler } from "@/lib/discovery/handlers/venues";
import type { Ctx, Handler } from "@/lib/discovery/http";

const P = `evtest${Date.now().toString(36)}`;
let country = "";
let createdCountry = false;
let cityId = "";
const users: Record<string, User> = {};

async function call(h: Handler, user: User | null, method: "GET" | "POST", path: string, data?: unknown) {
  const url = new URL("http://localhost/api/" + path);
  const req = new Request(url, method === "POST" ? { method, body: JSON.stringify(data ?? {}), headers: { "content-type": "application/json" } } : {});
  const ctx: Ctx = { req, method, path: url.pathname.slice(5).split("/"), route: url.pathname.slice(5), url, user, staffVerified: true };
  try {
    const res = await h(ctx);
    if (!res) return { status: 0, data: null as never };
    const text = await res.text();
    return { status: res.status, data: (res.headers.get("content-type")?.includes("json") ? JSON.parse(text) : text) as never };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, data: { error: e.message } as never };
    if (e instanceof ZodError) return { status: 400, data: { error: e.message } as never };
    throw e;
  }
}
const ev = (u: User | null, m: "GET" | "POST", p: string, d?: unknown) => call(eventsHandler, u, m, p, d);
const vn = (u: User | null, m: "GET" | "POST", p: string, d?: unknown) => call(venuesHandler, u, m, p, d);

let dbReady = true;
beforeAll(async () => {
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    dbReady = false;
    console.warn("events-db.test: database unavailable, skipping");
    return;
  }
  const c = await db.country.findFirst({ select: { code: true } });
  if (c) country = c.code;
  else {
    country = "ZZ";
    await db.country.create({ data: { code: "ZZ", name: `${P} test country` } });
    createdCountry = true;
  }
  const city = await db.city.create({ data: { slug: `${P}-city`, name: `${P} City`, asciiName: `${P} City`, countryCode: country, lat: 52.52, lng: 13.405, timezone: "Europe/Berlin" } });
  cityId = city.id;
  for (const name of ["owner", "alice", "bob", "carol", "admin"])
    users[name] = await db.user.create({
      data: { email: `${P}-${name}@example.test`, username: `${P}_${name}`.slice(0, 30), name: `${P} ${name}`, ageConfirmedAt: new Date(), role: name === "admin" ? "ADMIN" : "SUBSCRIBER" },
    });
});

afterAll(async () => {
  if (!dbReady) return;
  const ids = Object.values(users).map((u) => u.id);
  const events = await db.event.findMany({ where: { cityId }, select: { id: true } });
  const venues = await db.venue.findMany({ where: { cityId }, select: { id: true } });
  await db.savedItem.deleteMany({ where: { userId: { in: ids } } });
  await db.event.deleteMany({ where: { cityId } });
  await db.venue.deleteMany({ where: { cityId } });
  await db.organizer.deleteMany({ where: { OR: [{ ownerId: { in: ids } }, { cityId }] } });
  await db.artist.deleteMany({ where: { slug: { startsWith: P } } });
  await db.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: [...events, ...venues].map((x) => x.id) } }] } });
  await db.notification.deleteMany({ where: { userId: { in: ids } } });
  await db.userBlock.deleteMany({ where: { OR: [{ blockerId: { in: ids } }, { blockedId: { in: ids } }] } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.city.delete({ where: { id: cityId } });
  if (createdCountry) await db.country.delete({ where: { code: country } });
  await db.$disconnect();
});

const future = (days: number) => new Date(Date.now() + days * 86400000).toISOString();

describe("events API (database)", () => {
  it("lists the public events of the communities a creator runs, and nothing else", async () => {
    if (!dbReady) return;
    const { owner } = users;
    const community = (visibility: "PUBLIC" | "PRIVATE") =>
      db.community.create({ data: { slug: `${P}-c-${visibility.toLowerCase()}`, name: `${P} ${visibility}`, description: "", category: "SOCIAL", visibility, ownerId: owner.id, cityId } });
    const event = (title: string, communityId: string | null, visibility: "PUBLIC" | "PRIVATE" = "PUBLIC") =>
      db.event.create({ data: { slug: `${P}-${title}`, title: `${P} ${title}`, category: "social", startsAt: new Date(future(5)), timezone: "Europe/Berlin", cityId, createdById: owner.id, communityId, visibility, status: "PUBLISHED" } });
    const open = await community("PUBLIC"), closed = await community("PRIVATE");
    await event("open", open.id);
    await event("hidden", open.id, "PRIVATE");
    await event("closed", closed.id);
    await event("solo", null); // the event page does not name the account behind it, so the profile must not either
    const r = await ev(null, "GET", `events?communityOwner=${owner.username}`);
    expect((r.data as { items: { title: string }[] }).items.map((e) => e.title)).toEqual([`${P} open`]);
    await db.event.deleteMany({ where: { cityId } });
    await db.community.deleteMany({ where: { id: { in: [open.id, closed.id] } } });
  });
  it("enforces private access, capacity, waitlist promotion and check-in", async () => {
    if (!dbReady) return;
    const { owner, alice, bob, carol } = users;
    const created = await ev(owner, "POST", "events", {
      title: `${P} private rave`,
      category: "techno",
      genres: ["techno"],
      startsAt: future(3),
      city: `${P}-city`,
      capacity: 1,
      visibility: "PRIVATE",
      newOrganizer: { name: `${P} Crew` },
      artists: [`${P} DJ One`],
      recurrence: "FREQ=WEEKLY;BYDAY=FR",
    });
    expect(created.status).toBe(201);
    const { slug, inviteUrl, status } = created.data as { slug: string; inviteUrl: string; status: string };
    expect(status).toBe("PUBLISHED");
    const invite = new URL("http://x" + inviteUrl).searchParams.get("invite")!;
    const stored = await db.event.findUnique({ where: { slug } });
    const date = new Intl.DateTimeFormat("sv-SE", { timeZone: stored!.timezone }).format(stored!.startsAt);
    const skip = `events/${slug}/skip`;
    expect((await ev(alice, "POST", skip, { date })).status).toBe(403);
    expect((await ev(owner, "POST", skip, { date: "invalid" })).status).toBe(400);
    for (let i = 0; i < 2; i++) expect((await ev(owner, "POST", skip, { date })).status).toBe(200);
    expect(await db.eventExclusion.count({ where: { eventId: stored!.id } })).toBe(1);
    expect(stored!.inviteToken).not.toBe(invite); // hashed at rest

    // Private: hidden from strangers, from listings and from signed-out viewers; token or invite grants access.
    expect((await ev(carol, "GET", `events/${slug}`)).status).toBe(404);
    expect((await ev(null, "GET", `events/${slug}`)).status).toBe(404);
    expect((await ev(carol, "POST", `events/${slug}/rsvp`, { status: "GOING" })).status).toBe(404);
    const list = await ev(null, "GET", `events?city=${P}-city`);
    // By slug: other test files publish events at the same place while this one runs.
    expect(list.status).toBe(200);
    expect((list.data as { items: { slug: string }[] }).items.map((e) => e.slug)).not.toContain(slug);
    expect((await ev(null, "GET", `events/${slug}?invite=${invite}`)).status).toBe(200);
    expect((await ev(owner, "POST", `events/${slug}/invite`, { usernames: [carol.username] })).status).toBe(200);
    expect((await ev(carol, "GET", `events/${slug}`)).status).toBe(200);

    // Capacity 1: alice goes, bob is waitlisted.
    const a = await ev(alice, "POST", `events/${slug}/rsvp`, { status: "GOING", invite, showAttendance: true });
    expect(a.data).toMatchObject({ status: "GOING" });
    const b = await ev(bob, "POST", `events/${slug}/rsvp`, { status: "GOING", invite });
    expect(b.data).toMatchObject({ status: "WAITLIST", ticketCode: null });

    // Detail shows only opted-in attendees.
    const detail = await ev(alice, "GET", `events/${slug}`);
    const d = detail.data as { attendees: { username: string }[]; counts: { going: number; waitlist: number }; recurrenceText: string; goTogetherHref: string };
    expect(d.attendees.map((x) => x.username)).toEqual([alice.username]);
    expect(d.counts).toMatchObject({ going: 1, waitlist: 1 });
    expect(d.recurrenceText).toBe("Every week on Friday");
    expect(d.goTogetherHref).toMatch(/^\/go-together\/event\//);

    // Alice cancels: bob is promoted and notified.
    await ev(alice, "POST", `events/${slug}/rsvp`, { status: "NONE" });
    const bobRsvp = await db.eventRsvp.findFirst({ where: { event: { slug }, userId: bob.id } });
    expect(bobRsvp!.status).toBe("GOING");
    expect(await db.notification.count({ where: { userId: bob.id, type: "event.waitlist.promoted" } })).toBe(1);

    // Check-in: managers only, and only once.
    expect((await ev(alice, "POST", `events/${slug}/check-in`, { code: bobRsvp!.ticketCode })).status).toBe(403);
    const first = await ev(owner, "POST", `events/${slug}/check-in`, { code: bobRsvp!.ticketCode.toLowerCase() });
    expect(first.status).toBe(200);
    expect((await ev(owner, "POST", `events/${slug}/check-in`, { code: bobRsvp!.ticketCode })).status).toBe(409);
    // By name from the guest list: the same rules (managers only, once, this event's guests only).
    expect((await ev(alice, "POST", `events/${slug}/check-in`, { rsvpId: bobRsvp!.id })).status).toBe(403);
    expect((await ev(owner, "POST", `events/${slug}/check-in`, { rsvpId: bobRsvp!.id })).status).toBe(409);
    expect((await ev(owner, "POST", `events/${slug}/check-in`, { rsvpId: "not-a-guest" })).status).toBe(404);
    await db.eventRsvp.update({ where: { id: bobRsvp!.id }, data: { checkedInAt: null } });
    expect(await ev(owner, "POST", `events/${slug}/check-in`, { rsvpId: bobRsvp!.id })).toMatchObject({ status: 200, data: { rsvpId: bobRsvp!.id } });

    // Tickets, ics, manage view, organizer dashboard.
    const tickets = await ev(bob, "GET", "tickets");
    expect((tickets.data as { ticketCode: string }[])[0].ticketCode).toBe(bobRsvp!.ticketCode);
    const ics = await ev(bob, "GET", `events/${slug}/ics`);
    expect(ics.data as string).toContain("RRULE:FREQ=WEEKLY;BYDAY=FR");
    expect((await ev(carol, "GET", `events/${slug}/manage`)).status).toBe(403);
    const manage = await ev(owner, "GET", `events/${slug}/manage`);
    expect((manage.data as { stats: { checkedIn: number } }).stats.checkedIn).toBe(1);
    const org = await db.organizer.findFirst({ where: { ownerId: owner.id } });
    const dash = await ev(owner, "GET", `organizers/${org!.slug}/dashboard`);
    expect((dash.data as { totals: { checkedIn: number } }).totals.checkedIn).toBe(1);
  });

  it("tells guests about a new time or place, but not about other edits", async () => {
    if (!dbReady) return;
    const base = { title: `${P} Moving Night`, category: "social", startsAt: new Date(Date.now() + 5 * 86400e3).toISOString(), city: `${P}-city`, venueName: "Old hall", isFree: true, visibility: "PUBLIC" };
    const created = await ev(users.owner, "POST", "events", base);
    expect(created.status).toBeLessThan(300);
    const { id } = created.data as { id: string };
    expect((await ev(users.alice, "POST", `events/${id}/rsvp`, { status: "GOING" })).status).toBeLessThan(300);
    const told = () => db.notification.findMany({ where: { userId: users.alice.id, type: "event.changed" }, orderBy: { createdAt: "asc" } });

    expect((await ev(users.owner, "POST", `events/${id}/update`, { ...base, description: "More detail" })).status).toBe(200);
    expect(await told()).toHaveLength(0);

    const later = new Date(Date.now() + 6 * 86400e3).toISOString();
    expect((await ev(users.owner, "POST", `events/${id}/update`, { ...base, startsAt: later, venueName: "New hall" })).status).toBe(200);
    const rows = await told();
    expect(rows).toHaveLength(1);
    expect(rows[0].text).toContain("new time and place");
    expect(await db.notification.count({ where: { userId: users.owner.id, type: "event.changed" } })).toBe(0);
  });

  it("with review on, a member's content edit to a published public event goes back to review; RSVPs stay", async () => {
    if (!dbReady) return;
    const key = "events.requireReview";
    const prior = await db.platformSetting.findUnique({ where: { key } });
    const review = (on: boolean) => db.platformSetting.upsert({ where: { key }, create: { key, value: on }, update: { value: on } });
    try {
      const base = { title: `${P} Garden Brunch`, category: "social", startsAt: future(7), city: `${P}-city`, venueName: "Garden", isFree: true, visibility: "PUBLIC" };
      const created = await ev(users.owner, "POST", "events", base);
      expect(created.status).toBeLessThan(300);
      const { id } = created.data as { id: string };
      await db.event.update({ where: { id }, data: { status: "PUBLISHED" } });
      expect((await ev(users.alice, "POST", `events/${id}/rsvp`, { status: "GOING" })).status).toBeLessThan(300);
      const queued = () => db.notification.count({ where: { userId: users.admin.id, type: "event.review", text: { contains: "Garden Brunch" } } });
      const before = await queued();

      // Review off: edits publish at once (unchanged behaviour).
      await review(false);
      const off = await ev(users.owner, "POST", `events/${id}/update`, { ...base, description: "Bring a hat" });
      expect((off.data as { status: string }).status).toBe("PUBLISHED");

      // Review on: a time-only edit stays published, a title change goes back to review.
      await review(true);
      const timeOnly = await ev(users.owner, "POST", `events/${id}/update`, { ...base, description: "Bring a hat", startsAt: future(8) });
      expect((timeOnly.data as { status: string }).status).toBe("PUBLISHED");
      const retitled = await ev(users.owner, "POST", `events/${id}/update`, { ...base, description: "Bring a hat", startsAt: future(8), title: `${P} Garden Brunch (new)` });
      expect((retitled.data as { status: string }).status).toBe("PENDING_REVIEW");
      expect((await db.event.findUniqueOrThrow({ where: { id } })).status).toBe("PENDING_REVIEW");
      expect(await db.eventRsvp.count({ where: { eventId: id, userId: users.alice.id, status: "GOING" } })).toBe(1);
      expect(await queued()).toBe(before + 1);

      // Staff edits never send an event back to review.
      await db.event.update({ where: { id }, data: { status: "PUBLISHED" } });
      await review(true);
      const staff = await ev(users.admin, "POST", `events/${id}/update`, { ...base, title: `${P} Garden Brunch (staff)` });
      expect((staff.data as { status: string }).status).toBe("PUBLISHED");
    } finally {
      if (prior) await db.platformSetting.update({ where: { key }, data: { value: prior.value as never } });
      else await db.platformSetting.deleteMany({ where: { key } });
    }
  });

  it("approval flow, adult review queue, adult gating and blocks", async () => {
    if (!dbReady) return;
    const { owner, alice, bob, admin } = users;
    const r = await ev(owner, "POST", "events", { title: `${P} supper club`, category: "social-dinner", startsAt: future(5), city: `${P}-city`, requireApproval: true });
    const slug = (r.data as { slug: string }).slug;
    expect((await ev(alice, "POST", `events/${slug}/rsvp`, { status: "GOING" })).data).toMatchObject({ status: "PENDING_APPROVAL" });
    const pending = await db.eventRsvp.findFirst({ where: { event: { slug }, userId: alice.id } });
    expect((await ev(alice, "POST", `events/${slug}/rsvps/${pending!.id}/approve`)).status).toBe(403);
    expect((await ev(owner, "POST", `events/${slug}/rsvps/${pending!.id}/approve`)).data).toMatchObject({ status: "GOING" });

    // Public listing works and supports filters.
    const listed = await ev(null, "GET", `events?city=${P}-city&category=social-dinner&preset=this-week`);
    expect(listed.status).toBe(200);
    expect(Array.isArray((listed.data as { items: unknown[] }).items)).toBe(true);

    // Adult events go to review and are gated.
    const adult = await ev(owner, "POST", "events", { title: `${P} adult night`, category: "nightlife", startsAt: future(2), city: `${P}-city`, isAdult: true });
    expect((adult.data as { status: string }).status).toBe("PENDING_REVIEW");
    const aslug = (adult.data as { slug: string }).slug;
    expect((await ev(bob, "GET", `events/${aslug}`)).status).toBe(404);
    expect((await ev(admin, "POST", `events/${aslug}/moderate`, { status: "PUBLISHED" })).status).toBe(200);
    expect((await ev(bob, "GET", `events/${aslug}`)).status).toBe(403);
    expect((await ev(null, "GET", `events/${aslug}?adult=1`)).status).toBe(403);
    expect((await ev(bob, "GET", `events/${aslug}?adult=1`)).status).toBe(200);
    const party = await ev(owner, "POST", "events", { title: `${P} house party`, category: "private-party", startsAt: future(2), city: `${P}-city` });
    expect((party.data as { status: string }).status).toBe("PENDING_REVIEW");

    // Blocks hide the event in both directions.
    await db.userBlock.create({ data: { blockerId: bob.id, blockedId: owner.id } });
    expect((await ev(bob, "GET", `events/${slug}`)).status).toBe(404);
    const bl = await ev(bob, "GET", `events?city=${P}-city`);
    expect((bl.data as { items: { slug: string }[] }).items.some((i) => i.slug === slug)).toBe(false);
  });
});

describe("venues API (database)", () => {
  it("submission, reviews, favorites, claims and adult gating", async () => {
    if (!dbReady) return;
    const { alice, bob, admin } = users;
    const sub = await vn(alice, "POST", "venues", { name: `${P} Club`, category: "NIGHTCLUB", city: `${P}-city`, lat: 52.51, lng: 13.4, openingHours: "Fr,Sa 23:00-06:00" });
    expect(sub.status).toBe(201);
    const { slug, status } = sub.data as { slug: string; status: string };
    expect(status).toBe("PENDING_REVIEW");
    expect((await vn(bob, "GET", `venues/${slug}`)).status).toBe(404);
    expect((await vn(alice, "GET", `venues/${slug}`)).status).toBe(200);
    expect((await vn(bob, "POST", `venues/${slug}/status`, { status: "ACTIVE" })).status).toBe(403);
    expect((await vn(admin, "POST", `venues/${slug}/status`, { status: "ACTIVE" })).status).toBe(200);

    expect((await vn(bob, "POST", `venues/${slug}/reviews`, { rating: 6 })).status).toBe(400);
    expect((await vn(bob, "POST", `venues/${slug}/reviews`, { rating: 4, body: "Great sound" })).status).toBe(201);
    expect((await vn(bob, "POST", `venues/${slug}/reviews`, { rating: 2, body: "Edited" })).status).toBe(200);
    expect((await vn(alice, "POST", `venues/${slug}/reviews`, { rating: 5 })).status).toBe(201);
    let v = await db.venue.findUnique({ where: { slug } });
    expect(v).toMatchObject({ ratingCount: 2, ratingAvg: 3.5 });
    const review = await db.venueReview.findFirst({ where: { venueId: v!.id, userId: bob.id } });
    expect((await vn(alice, "POST", `venues/${slug}/reviews/${review!.id}/remove`)).status).toBe(403);
    expect((await vn(admin, "POST", `venues/${slug}/reviews/${review!.id}/remove`)).status).toBe(200);
    v = await db.venue.findUnique({ where: { slug } });
    expect(v).toMatchObject({ ratingCount: 1, ratingAvg: 5 });

    expect((await vn(bob, "POST", `venues/${slug}/favorite`)).data).toEqual({ favorited: true });
    expect(((await vn(bob, "GET", "venues/favorites")).data as { slug: string }[]).map((x) => x.slug)).toEqual([slug]);
    expect((await vn(bob, "POST", `venues/${slug}/favorite`)).data).toEqual({ favorited: false });

    expect((await vn(bob, "POST", `venues/${slug}/claim`, { message: "I run the door on Fridays." })).status).toBe(201);
    expect((await vn(bob, "POST", `venues/${slug}/claim`, { message: "I run the door on Fridays." })).status).toBe(409);
    const claims = (await vn(admin, "GET", "venues/claims")).data as { venue: { slug: string } }[];
    expect(claims.some((c) => c.venue?.slug === slug)).toBe(true);
    expect((await vn(admin, "POST", `venues/${slug}/claim/approve`, { userId: bob.id })).status).toBe(200);
    expect((await db.venue.findUnique({ where: { slug } }))!.claimedById).toBe(bob.id);
    expect((await vn(bob, "GET", `venues/${slug}`)).data).toMatchObject({ canEdit: true, claimedByMe: true });

    const list = await vn(null, "GET", `venues?city=${P}-city&category=NIGHTCLUB&maxKm=5&sort=distance`);
    const items = (list.data as { items: { slug: string; distanceKm: number; openNow: boolean | null }[] }).items;
    expect(items.map((i) => i.slug)).toEqual([slug]);
    expect(items[0].distanceKm).toBeGreaterThan(0);

    const strip = await vn(admin, "POST", "venues", { name: `${P} Strip`, category: "STRIP_CLUB", city: `${P}-city`, lat: 52.5, lng: 13.41 });
    const sslug = (strip.data as { slug: string }).slug;
    expect((await vn(null, "GET", `venues/${sslug}?adult=1`)).status).toBe(403);
    expect((await vn(bob, "GET", `venues/${sslug}?adult=1`)).status).toBe(200);
    const pub = (await vn(null, "GET", `venues?city=${P}-city`)).data as { items: { slug: string }[] };
    expect(pub.items.some((i) => i.slug === sslug)).toBe(false);
    expect((await vn(alice, "POST", "venues", { name: "Far", category: "BAR", city: `${P}-city`, lat: 0, lng: 0 })).status).toBe(400);
  });
});

it("rotates calendar links and updates a cancellation under the original UID", async () => {
  if (!dbReady) return;
  const { alice } = users;
  const create = async () => {
    const response = await call(calendarFeed, alice, "POST", "calendar-feed/create");
    return (response.data as { path: string }).path.slice("/api/".length);
  };
  const get = (path: string) => call(calendarFeed, null, "GET", path);
  const event = await db.event.create({ data: {
    cityId, timezone: "Europe/Berlin", slug: P + "-feed", title: P + " feed", startsAt: new Date(), category: "music",
    rsvps: { create: { userId: alice.id, status: "GOING", ticketCode: P + "-secret" } },
  } });
  const first = await create();
  const link = await create();
  expect((await get(first)).status).toBe(404);
  const entry = (ics: string) => ics.split("BEGIN:VEVENT").find(part => part.includes("UID:" + event.id + "@meet-date-party")) ?? "";
  const before = entry((await get(link)).data as string);
  expect(before).toContain("STATUS:CONFIRMED");
  expect(before).not.toContain(P + "-secret");
  await db.event.update({ where: { id: event.id }, data: { status: "CANCELED" } });
  const after = entry((await get(link)).data as string);
  expect(after).toContain("UID:" + event.id + "@meet-date-party");
  expect(after).toContain("STATUS:CANCELLED");
  expect(Number(after.match(/SEQUENCE:(\d+)/)?.[1])).toBeGreaterThan(Number(before.match(/SEQUENCE:(\d+)/)?.[1]));
  await db.event.update({ where: { id: event.id }, data: { visibility: "PRIVATE" } });
  expect((await get(link)).data).not.toContain(event.id);
  await call(calendarFeed, alice, "POST", "calendar-feed/revoke");
  expect((await get(link)).status).toBe(404);
});

it("loads distinct event pages for equal PostGIS distances", async () => {
  if (!dbReady) return;
  const startsAt = new Date(future(2));
  const prefix = P + "-near";
  const make = (i: number) => ({
    id: prefix + i, title: prefix + i, slug: prefix + i, category: "music", cityId,
    timezone: "Europe/Berlin", startsAt, lat: 52.52, lng: 13.405,
  });
  const path = `events?city=${P}-city&sort=distance&limit=2&q=${prefix}`;
  try {
    await db.event.createMany({ data: [1, 2, 3, 4].map(make) });
    const first = (await ev(null, "GET", path)).data as { items: { id: string }[]; nextCursor: string };
    expect(first.items.map(item => item.id)).toEqual([prefix + 1, prefix + 2]);
    await db.event.create({ data: make(0) });
    const second = (await ev(null, "GET", path + "&cursor=" + first.nextCursor)).data as typeof first;
    expect(second.items.map(item => item.id)).toEqual([prefix + 3, prefix + 4]);
    expect(second.nextCursor).toBeNull();
  } finally {
    await db.event.deleteMany({ where: { cityId, id: { startsWith: prefix } } });
  }
});
