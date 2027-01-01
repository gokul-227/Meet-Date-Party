// DB integration: members plan events for their community; only its organizer or an admin takes one out again.
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";

vi.mock("@/lib/security", async (orig) => ({ ...(await orig<typeof import("@/lib/security")>()), checkOrigin: () => {} }));
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { communitiesHandler } from "@/lib/discovery/handlers/communities";
import { eventsHandler } from "@/lib/discovery/handlers/events";

const TAG = "cev" + Math.random().toString(36).slice(2, 8);
const u: Record<string, User> = {};
let cityId = "", slug = "", eventId = "";
const call = async (h: typeof eventsHandler, user: User | null, method: "GET" | "POST", route: string, data?: unknown) => {
  const url = new URL("http://localhost/api/" + route);
  const req = new Request(url, method === "POST" ? { method, headers: { "content-type": "application/json" }, body: JSON.stringify(data) } : {});
  try {
    const r = await h({ req, method, path: route.split("/"), route, url, user });
    return { status: r!.status, body: await r!.json() };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, body: { error: e.message } };
    throw e;
  }
};
const plan = (user: User) => call(eventsHandler, user, "POST", "events", { title: `${TAG} night`, category: "social", startsAt: new Date(Date.now() + 86400000).toISOString(), city: TAG, isFree: true, community: slug });
const listed = async (viewer: User | null) => (await call(communitiesHandler, viewer, "GET", `communities/${slug}/events`)).body.items as { id: string; mine: boolean }[];

beforeAll(async () => {
  for (const n of ["owner", "member", "other", "stranger"]) u[n] = await db.user.create({ data: { email: `${TAG}_${n}@example.test`, username: `${TAG}_${n}`, name: n, ageConfirmedAt: new Date(), emailVerifiedAt: new Date() } });
  await db.country.upsert({ where: { code: "XO" }, create: { code: "XO", name: TAG }, update: {} });
  cityId = (await db.city.create({ data: { slug: TAG, name: TAG, asciiName: TAG, countryCode: "XO", lat: 0, lng: 0, timezone: "UTC" } })).id;
  slug = `${TAG}-group`;
  await db.community.create({ data: { slug, name: TAG, category: "SOCIAL", ownerId: u.owner.id, members: { create: [{ userId: u.owner.id, role: "OWNER", status: "ACTIVE" }, { userId: u.member.id, status: "ACTIVE" }, { userId: u.other.id, status: "ACTIVE" }] } } });
});
afterAll(async () => {
  await db.event.deleteMany({ where: { cityId } });
  await db.community.deleteMany({ where: { slug } });
  await db.user.deleteMany({ where: { id: { in: Object.values(u).map((x) => x.id) } } });
  await db.city.delete({ where: { id: cityId } });
  await db.country.delete({ where: { code: "XO" } });
});

it("lists a member's event in the community; people outside it cannot add one", async () => {
  expect((await plan(u.stranger)).status).toBe(403);
  const r = await plan(u.member);
  expect(r.status).toBe(201);
  eventId = r.body.id;
  expect(await listed(null)).toMatchObject([{ id: eventId, mine: false }]);
  expect(await listed(u.member)).toMatchObject([{ id: eventId, mine: true }]);
  expect((await listed(null))[0]).not.toHaveProperty("createdById");
});

it("only the organizer or an admin takes the event out, and the event itself stays", async () => {
  const out = (user: User) => call(communitiesHandler, user, "POST", `communities/${slug}/events-remove`, { eventId });
  expect((await out(u.other)).status).toBe(403);
  expect((await out(u.owner)).status).toBe(200);
  expect(await listed(null)).toEqual([]);
  expect(await db.event.findUnique({ where: { id: eventId }, select: { status: true } })).toEqual({ status: "PUBLISHED" });
  expect((await out(u.owner)).status).toBe(404);
});
