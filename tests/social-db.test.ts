// DB-backed tests for the social handlers. Creates rows prefixed with a unique tag and removes them afterwards.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import type { Ctx } from "@/lib/discovery/http";
import { outingsHandler } from "@/lib/discovery/handlers/outings";
import { communitiesHandler } from "@/lib/discovery/handlers/communities";
import { socialHandler } from "@/lib/discovery/handlers/social";

const TAG = "soctest" + Math.random().toString(36).slice(2, 8);
let A: User, B: User, C: User, D: User, E: User;
let cityId = "",
  citySlug = "",
  createdCountry = false,
  createdCity = false,
  eventId = "";
const outingIds: string[] = [];
const communityIds: string[] = [];

function ctx(user: User | null, method: "GET" | "POST", route: string, data?: unknown): Ctx {
  const url = new URL("http://localhost/api/" + route);
  const req = new Request(url, method === "POST" ? { method, body: JSON.stringify(data ?? {}), headers: { "content-type": "application/json" } } : {});
  const path = url.pathname.slice(5).split("/").filter(Boolean);
  return { req, method, path, route: path.join("/"), url, user };
}
async function call(user: User | null, method: "GET" | "POST", route: string, data?: unknown) {
  const h = route.startsWith("outings") || route.startsWith("go-together") ? outingsHandler : route.startsWith("communities") ? communitiesHandler : socialHandler;
  try {
    const r = await h(ctx(user, method, route, data));
    if (!r) return { status: 0, body: null };
    return { status: r.status, body: await r.json() };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, body: { error: e.message } };
    throw e;
  }
}
const mkUser = (n: string, extra = {}) =>
  db.user.create({ data: { email: `${TAG}_${n}@example.test`, username: `${TAG}_${n}`, name: `${TAG} ${n}`, ageConfirmedAt: new Date(), emailVerifiedAt: new Date(), ...extra } });

beforeAll(async () => {
  // Always a city of its own: one borrowed from another test file can be deleted while this one runs.
  if (!(await db.country.findUnique({ where: { code: "XT" } }))) {
    await db.country.create({ data: { code: "XT", name: `${TAG} land` } });
    createdCountry = true;
  }
  const city = await db.city.create({ data: { slug: `${TAG}-city`, name: "Test", asciiName: "Test", countryCode: "XT", lat: 0, lng: 0, timezone: "UTC" }, select: { id: true, slug: true } });
  createdCity = true;
  cityId = city.id;
  citySlug = city.slug;
  [A, B, C, D, E] = await Promise.all([mkUser("a"), mkUser("b"), mkUser("c"), mkUser("d"), mkUser("e", { suspended: true })]);
  const prof = { interests: ["climbing", "wine"], musicGenres: ["techno"], intents: ["EVENT_COMPANION"], homeCityId: cityId, showInGoTogether: true };
  for (const u of [A, B, D, E]) await db.userProfile.create({ data: { userId: u.id, ...prof } });
  await db.userBlock.create({ data: { blockerId: D.id, blockedId: A.id } }); // D blocked A: must be hidden both ways
  const ev = await db.event.create({ data: { slug: `${TAG}-event`, title: `${TAG} party`, category: "techno", startsAt: new Date(Date.now() + 86400_000), timezone: "UTC", cityId } });
  eventId = ev.id;
  for (const u of [B, D, E]) await db.eventRsvp.create({ data: { eventId, userId: u.id, status: "GOING", lookingForCompany: true, ticketCode: `${TAG}-${u.id}` } });
});

afterAll(async () => {
  const userIds = [A, B, C, D, E].filter(Boolean).map((u) => u.id);
  await db.conversation.deleteMany({ where: { OR: [{ contextId: { in: [...outingIds, ...communityIds, eventId] } }, { participants: { some: { userId: { in: userIds } } } }] } });
  await db.community.deleteMany({ where: { id: { in: communityIds } } });
  await db.event.deleteMany({ where: { id: eventId } });
  await db.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
  await db.user.deleteMany({ where: { id: { in: userIds } } });
  for (const id of userIds) await db.rateLimit.deleteMany({ where: { key: { contains: id } } });
  if (createdCity) await db.city.delete({ where: { id: cityId } });
  if (createdCountry) await db.country.delete({ where: { code: "XT" } });
  await db.$disconnect();
});

describe("outing state machine and chat sync", () => {
  it("request, accept, full, leave and reopen keep the chat = host + accepted", async () => {
    const created = await call(A, "POST", "outings", { kind: "GROUP_OUTING", title: `${TAG} drinks`, citySlug, startsAt: new Date(Date.now() + 7200_000).toISOString(), maxSize: 3 });
    expect(created.status).toBe(201);
    const id = created.body.id;
    outingIds.push(id);

    expect((await call(B, "POST", `outings/${id}/request`, { message: "hi" })).body.status).toBe("REQUESTED");
    expect(await db.notification.count({ where: { userId: A.id, type: "outing" } })).toBe(1);
    expect((await call(B, "POST", `outings/${id}/respond`, { userId: B.id, action: "accept" })).status).toBe(403); // only host
    expect((await call(A, "POST", `outings/${id}/respond`, { userId: B.id, action: "accept" })).body.status).toBe("ACCEPTED");
    await call(C, "POST", `outings/${id}/request`, {});
    await call(A, "POST", `outings/${id}/respond`, { userId: C.id, action: "accept" });

    let o = await db.outing.findUniqueOrThrow({ where: { id }, include: { members: true } });
    expect(o.status).toBe("FULL");
    const parts = async () => (await db.conversationParticipant.findMany({ where: { conversationId: o.conversationId! } })).map((p) => p.userId).sort();
    expect(await parts()).toEqual([A.id, B.id, C.id].sort());

    // D blocked A: the outing is invisible to D.
    expect((await call(D, "GET", `outings/${id}`)).status).toBe(404);

    expect((await call(B, "POST", `outings/${id}/leave`)).body.status).toBe("LEFT");
    o = await db.outing.findUniqueOrThrow({ where: { id }, include: { members: true } });
    expect(o.status).toBe("OPEN");
    expect(await parts()).toEqual([A.id, C.id].sort());
  });
});

describe("suspended accounts in outings", () => {
  it("a suspended member disappears from member lists and a suspended host's outing is hidden", async () => {
    const created = await call(B, "POST", "outings", { kind: "GROUP_OUTING", title: `${TAG} brunch`, citySlug, startsAt: new Date(Date.now() + 7200_000).toISOString(), maxSize: 5 });
    const id = created.body.id;
    outingIds.push(id);
    await call(C, "POST", `outings/${id}/request`, {});
    await call(B, "POST", `outings/${id}/respond`, { userId: C.id, action: "accept" });
    expect((await call(A, "GET", `outings/${id}`)).body.members.map((m: { user: { id: string } }) => m.user.id)).toContain(C.id);
    await db.user.update({ where: { id: C.id }, data: { suspended: true } });
    const seen = await call(A, "GET", `outings/${id}`);
    expect(seen.body.members.map((m: { user: { id: string } }) => m.user.id)).not.toContain(C.id);
    expect(JSON.stringify(seen.body)).not.toContain("suspended");
    await db.user.update({ where: { id: C.id }, data: { suspended: false } });
    await db.user.update({ where: { id: B.id }, data: { suspended: true } });
    expect((await call(A, "GET", `outings/${id}`)).status).toBe(404);
    await db.user.update({ where: { id: B.id }, data: { suspended: false } });
  });
});

describe("chat membership authorization", () => {
  it("only participants can read or post", async () => {
    const o = await db.outing.findFirstOrThrow({ where: { id: outingIds[0] } });
    const conv = o.conversationId!;
    expect((await call(C, "POST", `chats/${conv}/messages`, { body: "see you there" })).status).toBe(201);
    expect((await call(A, "GET", `chats/${conv}/messages`)).body.items).toHaveLength(1);
    expect((await call(B, "GET", `chats/${conv}/messages`)).status).toBe(404); // left the outing
    expect((await call(B, "POST", `chats/${conv}/messages`, { body: "x" })).status).toBe(404);
    expect((await call(D, "POST", `chats/event/${eventId}/join`)).status).toBe(200); // GOING rsvp
    expect((await call(C, "POST", `chats/event/${eventId}/join`)).status).toBe(403); // no rsvp
  });
});

describe("find someone to go with", () => {
  it("lists opted-in people with reasons, excluding self, blocked and suspended", async () => {
    await db.userProfile.update({ where: { userId: A.id }, data: { interests: ["climbing"] } });
    const r = await call(A, "GET", `go-together/event/${eventId}`);
    expect(r.status).toBe(200);
    const ids = r.body.people.map((p: { user: { id: string } }) => p.user.id);
    expect(ids).toEqual([B.id]);
    expect(r.body.people[0].reasons).toContain("Same home city");
    expect(r.body.people[0].score).toBeGreaterThan(0);
    expect(JSON.stringify(r.body)).not.toMatch(/"lat"|"lng"/);
  });
});

describe("private community visibility", () => {
  it("hides content until an admin approves the member", async () => {
    const c = await call(A, "POST", "communities", { name: `${TAG} club`, category: "SOCIAL", visibility: "PRIVATE" });
    expect(c.status).toBe(201);
    communityIds.push(c.body.id);
    const slug = c.body.slug;
    await call(A, "POST", `communities/${slug}/posts`, { body: "members only" });
    expect((await call(B, "GET", `communities/${slug}/posts`)).status).toBe(403);
    expect((await call(null, "GET", `communities/${slug}/members`)).status).toBe(401); // member lists need sign-up (sign-up gate)
    expect((await call(B, "POST", `communities/${slug}/join`)).body.status).toBe("PENDING");
    expect((await call(B, "GET", `communities/${slug}/posts`)).status).toBe(403);
    expect((await call(A, "POST", `communities/${slug}/members`, { userId: B.id, action: "approve" })).status).toBe(200);
    const posts = await call(B, "GET", `communities/${slug}/posts`);
    expect(posts.body.items).toHaveLength(1);
    const postId = posts.body.items[0].id;
    expect((await call(C, "GET", `social/reactions/${postId}`)).status).toBe(403);
    expect((await call(B, "POST", "social/react", { postId, kind: "LOVE" })).body.mine).toBe("LOVE");
    expect((await call(B, "POST", "social/react", { postId, kind: "WOW" })).body.counts).toEqual({ WOW: 1 });
  });
});

describe("community group chat", () => {
  it("is in the new member's Group chats as soon as they join a public community", async () => {
    const c = await call(A, "POST", "communities", { name: `${TAG} walkers`, category: "SOCIAL", visibility: "PUBLIC" });
    expect(c.status).toBe(201);
    communityIds.push(c.body.id);
    expect((await call(B, "POST", `communities/${c.body.slug}/join`)).body.status).toBe("ACTIVE");
    const list = await call(B, "GET", "chats");
    const chat = list.body.items.find((x: { kind: string; title: string }) => x.kind === "COMMUNITY" && x.title === `${TAG} walkers`);
    expect(chat).toBeTruthy();
    expect(chat.members).toBe(2);
    expect((await call(B, "POST", `chats/${chat.id}/messages`, { body: "Hello all" })).status).toBe(201);
    expect((await call(A, "GET", `chats/${chat.id}/messages`)).body.items.map((m: { body: string }) => m.body)).toContain("Hello all");
  });
});

describe("stories", () => {
  it("expired stories are not listed or viewable; viewers are author-only", async () => {
    const live = await call(B, "POST", "stories", { text: "hello" });
    expect(live.status).toBe(201);
    const old = await db.story.create({ data: { authorId: B.id, text: "old", expiresAt: new Date(Date.now() - 1000) } });
    await db.follow.create({ data: { followerId: C.id, followedId: B.id } });
    const bar = await call(C, "GET", "stories");
    const ids = bar.body.items.flatMap((g: { stories: { id: string }[] }) => g.stories.map((s) => s.id));
    expect(ids).toContain(live.body.id);
    expect(ids).not.toContain(old.id);
    expect((await call(C, "POST", `stories/${old.id}/view`)).status).toBe(404);
    const views = await Promise.all([1, 2].map(() => call(C, "POST", `stories/${live.body.id}/view`)));
    expect(views.map(view => view.status)).toEqual([200, 200]);
    expect((await call(C, "GET", `stories/${live.body.id}/viewers`)).status).toBe(403);
    expect((await call(B, "GET", `stories/${live.body.id}/viewers`)).body.items).toHaveLength(1);
  });
  it("profile route returns null for legacy profile/<username>", async () => {
    expect((await call(A, "GET", "profile/someone")).status).toBe(0);
    expect((await call(A, "GET", "profile/me")).status).toBe(200);
  });
});
