// DB integration: daily caps on unsolicited contact (new direct conversations, event and outing invitations).
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";

const TOKEN = "abl-" + Math.random().toString(36).slice(2);
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "fo_session" ? { value: TOKEN } : undefined), set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
vi.mock("@/lib/security", async (orig) => ({ ...(await orig<typeof import("@/lib/security")>()), checkOrigin: () => {} }));
import { db } from "@/lib/db";
import { hash, rateLimit, HttpError } from "@/lib/security";
import { POST } from "@/app/api/[...path]/route";
import type { Ctx } from "@/lib/discovery/http";
import { eventsHandler } from "@/lib/discovery/handlers/events";
import { outingsHandler } from "@/lib/discovery/handlers/outings";
import { communitiesHandler } from "@/lib/discovery/handlers/communities";
import { searchHandler } from "@/lib/discovery/handlers/search";
import { socialHandler } from "@/lib/discovery/handlers/social";
import { PEOPLE_READS_PER_HOUR } from "@/lib/security";

const TAG = "abl" + Math.random().toString(36).slice(2, 8);
let me: User, others: User[] = [];
let cityId = "", eventId = "", outingId = "", communityId = "", approvalEventId = "";
const mk = (n: string) =>
  db.user.create({ data: { email: `${TAG}_${n}@example.test`, username: `${TAG}_${n}`, name: `${n} Example`, ageConfirmedAt: new Date(), emailVerifiedAt: new Date() } });
const post = (path: string, body: unknown) =>
  POST(new Request("http://localhost/api/" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), {
    params: Promise.resolve({ path: path.split("/") }),
  });
function ctx(user: User, route: string, data: unknown): Ctx {
  const url = new URL("http://localhost/api/" + route);
  const req = new Request(url, { method: "POST", body: JSON.stringify(data), headers: { "content-type": "application/json" } });
  const path = route.split("/");
  return { req, method: "POST", path, route, url, user };
}
async function call(h: typeof eventsHandler, user: User, route: string, data: unknown) {
  try {
    const r = await h(ctx(user, route, data));
    return { status: r!.status, body: await r!.json() };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, body: { error: e.message } };
    throw e;
  }
}
const preload = (key: string, count: number) =>
  db.rateLimit.upsert({ where: { key }, create: { key, count, expiresAt: new Date(Date.now() + 3600_000) }, update: { count, expiresAt: new Date(Date.now() + 3600_000) } });

beforeAll(async () => {
  me = await mk("me");
  others = await Promise.all(["a", "b", "c"].map(mk));
  await db.session.create({ data: { tokenHash: hash(TOKEN), userId: me.id, expiresAt: new Date(Date.now() + 3600_000) } });
  // Its own city and country: one borrowed from another test file can disappear while this file runs.
  const country = await db.country.upsert({ where: { code: "XB" }, create: { code: "XB", name: "Test" }, update: {} });
  const city = await db.city.create({ data: { slug: `${TAG}-city`, name: "T", asciiName: "T", countryCode: country.code, lat: 0, lng: 0, timezone: "UTC" } });
  cityId = city.id;
  const ev = await db.event.create({ data: { slug: `${TAG}-ev`, title: `${TAG} party`, category: "techno", startsAt: new Date(Date.now() + 86400_000), timezone: "UTC", cityId, createdById: me.id } });
  eventId = ev.id;
  const community = await db.community.create({ data: { slug: `${TAG}-club`, name: `${TAG} club`, category: "SOCIAL", visibility: "PRIVATE", ownerId: me.id, members: { create: { userId: me.id, role: "OWNER", status: "ACTIVE" } } } });
  communityId = community.id;
  approvalEventId = (await db.event.create({ data: { slug: `${TAG}-ev2`, title: `${TAG} guestlist`, category: "techno", startsAt: new Date(Date.now() + 86400_000), timezone: "UTC", cityId, createdById: me.id, requireApproval: true } })).id;
  outingId = (await db.outing.create({ data: { hostId: me.id, kind: "GROUP_OUTING", title: `${TAG} drinks`, cityId, startsAt: new Date(Date.now() + 86400_000), maxSize: 10 } })).id;
});
afterAll(async () => {
  const ids = [me, ...others].map((u) => u.id);
  await db.conversation.deleteMany({ where: { participants: { some: { userId: { in: ids } } } } });
  await db.conversation.deleteMany({ where: { contextId: outingId } });
  await db.event.deleteMany({ where: { id: { in: [eventId, approvalEventId] } } });
  await db.community.deleteMany({ where: { id: communityId } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.city.deleteMany({ where: { slug: `${TAG}-city` } });
  for (const id of ids) await db.rateLimit.deleteMany({ where: { key: { contains: id } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: TAG } } });
  await db.$disconnect();
});

describe("abuse limits", () => {
  it("rateLimit counts a cost of several units at once", async () => {
    const key = `${TAG}-cost`;
    await rateLimit(key, 10, 60, "x", 6);
    await expect(rateLimit(key, 10, 60, "limited", 5)).rejects.toMatchObject({ status: 429, message: "limited" });
  });

  it("caps new direct conversations per day, but reopening an existing one is free", async () => {
    const first = await post("conversations", { recipientId: others[0].id });
    expect(first.status).toBe(200);
    await preload("dm-new-day:" + me.id, 30);
    const again = await post("conversations", { recipientId: others[0].id });
    expect(again.status).toBe(200); // existing conversation
    const fresh = await post("conversations", { recipientId: others[1].id });
    expect(fresh.status).toBe(429);
    expect(await db.conversation.count({ where: { participants: { some: { userId: others[1].id } } } })).toBe(0);
  });

  it("caps the people one member can invite to events per day", async () => {
    await preload(`event-invitees:${me.id}`, 199);
    const r = await call(eventsHandler, me, `events/${eventId}/invite`, { usernames: [others[0].username, others[1].username] });
    expect(r.status).toBe(429);
    expect(await db.eventInvite.count({ where: { eventId } })).toBe(0);
    await db.rateLimit.delete({ where: { key: `event-invitees:${me.id}` } });
    const ok = await call(eventsHandler, me, `events/${eventId}/invite`, { usernames: [others[0].username] });
    expect(ok.body.invited).toBe(1);
  });

  it("asking to join, leaving and asking again notifies the host once", async () => {
    const guest = others[1];
    for (let i = 0; i < 3; i++) {
      expect((await call(outingsHandler, guest, `outings/${outingId}/request`, {})).body.status).toBe("REQUESTED");
      expect((await call(outingsHandler, guest, `outings/${outingId}/leave`, {})).body.status).toBe("LEFT");
    }
    expect(await db.notification.count({ where: { userId: me.id, type: "outing" } })).toBe(1);
    await db.outingMember.deleteMany({ where: { outingId } });
  });

  it("join requests to a private community notify its admins once a day", async () => {
    const guest = others[2];
    for (let i = 0; i < 3; i++) {
      expect((await call(communitiesHandler, guest, `communities/${TAG}-club/join`, {})).body.status).toBe("PENDING");
      expect((await call(communitiesHandler, guest, `communities/${TAG}-club/leave`, {})).status).toBe(200);
    }
    expect(await db.notification.count({ where: { userId: me.id, type: "community" } })).toBe(1);
  });

  it("a join request from someone the admin blocked does not reach the admin", async () => {
    const blocked = others[1];
    await db.userBlock.create({ data: { blockerId: me.id, blockedId: blocked.id } });
    try {
      const before = await db.notification.count({ where: { userId: me.id, type: "community" } });
      await call(communitiesHandler, blocked, `communities/${TAG}-club/join`, {});
      expect(await db.notification.count({ where: { userId: me.id, type: "community" } })).toBe(before);
    } finally {
      await call(communitiesHandler, blocked, `communities/${TAG}-club/leave`, {});
      await db.userBlock.deleteMany({ where: { blockerId: me.id, blockedId: blocked.id } });
    }
  });

  it("guest-list requests notify the organizer once a day", async () => {
    const guest = others[2];
    for (let i = 0; i < 3; i++) {
      expect((await call(eventsHandler, guest, `events/${approvalEventId}/rsvp`, { status: "GOING" })).body.status).toBe("PENDING_APPROVAL");
      expect((await call(eventsHandler, guest, `events/${approvalEventId}/rsvp`, { status: "NONE" })).status).toBe(200);
    }
    expect(await db.notification.count({ where: { userId: me.id, type: "event.rsvp.request" } })).toBe(1);
  });

  it("limits how many member listings one account can read per hour", async () => {
    await db.userProfile.create({ data: { userId: others[0].id, openToNetworking: true, headline: "findable" } });
    const get = async (h: typeof eventsHandler, route: string) => {
      const url = new URL("http://localhost/api/" + route);
      const path = url.pathname.slice(5).split("/");
      try {
        const r = await h({ req: new Request(url), method: "GET", path, route: path.join("/"), url, user: me });
        return { status: r!.status, body: await r!.json() };
      } catch (e) {
        if (e instanceof HttpError) return { status: e.status, body: null };
        throw e;
      }
    };
    const search = () => get(searchHandler, `search?q=${TAG}&type=people`);
    expect((await search()).body.results.people.map((p: { id: string }) => p.id)).toContain(others[0].id);
    await preload(`people-read:${me.id}`, PEOPLE_READS_PER_HOUR);
    expect((await search()).body.results.people).toEqual([]);
    expect((await get(socialHandler, "social/people")).status).toBe(429);
  });

  it("caps outing invitations per day", async () => {
    await preload(`outing-invite:${me.id}`, 40);
    const r = await call(outingsHandler, me, `outings/${outingId}/invite`, { username: others[2].username });
    expect(r.status).toBe(429);
    expect(await db.outingMember.count({ where: { outingId } })).toBe(0);
  });
});
