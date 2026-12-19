// Regression tests for the signed-in QA round: one user per role, rows tagged and removed afterwards.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { conversations, thread } from "@/lib/queries";
import { canReadPpvOrTier } from "@/lib/discovery/creator-access";
import { socialHandler } from "@/lib/discovery/handlers/social";
import { geoHandler } from "@/lib/discovery/handlers/geo";
import { searchHandler } from "@/lib/discovery/handlers/search";
import type { Ctx } from "@/lib/discovery/http";
import { startStep } from "@/components/dating/context";
import { remove } from "@/components/dating/api";

const TAG = "qaround" + Math.random().toString(36).slice(2, 8);
let member: User, outsider: User, creator: User;
let cityId = "",
  eventId = "";
const communityIds: string[] = [];

function ctx(user: User | null, method: "GET" | "POST", route: string, data?: unknown): Ctx {
  const url = new URL("http://localhost/api/" + route);
  const req = new Request(url, method === "POST" ? { method, body: JSON.stringify(data ?? {}), headers: { "content-type": "application/json" } } : {});
  const parts = url.pathname.slice(5).split("/").filter(Boolean);
  return { req, method, path: parts, route: parts.join("/"), url, user };
}
const mkUser = (n: string, extra = {}) =>
  db.user.create({ data: { email: `${TAG}_${n}@example.test`, username: `${TAG}_${n}`, name: `${TAG} ${n}`, ageConfirmedAt: new Date(), emailVerifiedAt: new Date(), ...extra } });

beforeAll(async () => {
  [member, outsider, creator] = await Promise.all([mkUser("member"), mkUser("outsider"), mkUser("creator", { role: "CREATOR" })]);
  await db.country.upsert({ where: { code: "XQ" }, create: { code: "XQ", name: `${TAG} land` }, update: {} });
  cityId = (await db.city.create({ data: { slug: `${TAG}-city`, name: `${TAG} City`, asciiName: `${TAG} City`, countryCode: "XQ", lat: 0, lng: 0, timezone: "UTC" } })).id;
  const day = 86_400_000;
  const ev = (slug: string, startsAt: Date, extra = {}) => db.event.create({ data: { slug: `${TAG}-${slug}`, title: `${TAG} ${slug}`, category: "techno", startsAt, timezone: "UTC", cityId, ...extra } });
  eventId = (await ev("next", new Date(Date.now() + day), { status: "PUBLISHED", visibility: "PUBLIC" })).id;
  await ev("past", new Date(Date.now() - 9 * day), { status: "PUBLISHED", visibility: "PUBLIC" });
  await ev("canceled", new Date(Date.now() + day), { status: "CANCELED", visibility: "PUBLIC" });
});

afterAll(async () => {
  const ids = [member, outsider, creator].filter(Boolean).map((u) => u.id);
  await db.conversation.deleteMany({ where: { participants: { some: { userId: { in: ids } } } } });
  await db.post.deleteMany({ where: { authorId: { in: ids } } });
  await db.community.deleteMany({ where: { id: { in: communityIds } } });
  await db.event.deleteMany({ where: { cityId } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.city.deleteMany({ where: { id: cityId } });
  await db.country.deleteMany({ where: { code: "XQ" } });
  await db.$disconnect();
});

const community = async (n: string, visibility: "PUBLIC" | "PRIVATE", extra = {}) => {
  const c = await db.community.create({
    data: { slug: `${TAG}-${n}`, name: `${TAG} ${n}`, category: "SOCIAL", ownerId: creator.id, visibility, cityId, members: { create: { userId: member.id, status: "ACTIVE" } }, ...extra },
  });
  communityIds.push(c.id);
  return c;
};

describe("private messages", () => {
  it("lists and opens only one-to-one chats; group chats stay at /chats", async () => {
    const people = { create: [{ userId: member.id }, { userId: creator.id }] };
    const direct = await db.conversation.create({ data: { kind: "DIRECT", pairKey: [member.id, creator.id].sort().join(":"), participants: people } });
    const group = await db.conversation.create({ data: { kind: "COMMUNITY", participants: people } });
    expect((await conversations(member)).map((c) => c.id)).toEqual([direct.id]);
    await expect(thread(member, direct.id)).resolves.toBeTruthy();
    await expect(thread(member, group.id)).rejects.toMatchObject({ status: 403 });
  });
});

describe("community posts read through the older comment routes", () => {
  it("follow the community's own rules", async () => {
    const open = await community("open", "PUBLIC");
    const closed = await community("closed", "PRIVATE");
    const post = (communityId: string) => db.post.create({ data: { authorId: creator.id, body: TAG, preview: TAG, consentConfirmed: true, visibility: "PUBLIC", published: true, communityId } });
    const [a, b] = [await post(open.id), await post(closed.id)];
    expect(await canReadPpvOrTier(a.id, null)).toBe(true);
    expect(await canReadPpvOrTier(b.id, null)).toBe(false);
    expect(await canReadPpvOrTier(b.id, outsider)).toBe(false);
    expect(await canReadPpvOrTier(b.id, member)).toBe(true);
    await db.communityMember.updateMany({ where: { communityId: closed.id, userId: member.id }, data: { status: "BANNED" } });
    expect(await canReadPpvOrTier(b.id, member)).toBe(false);
    await db.community.update({ where: { id: open.id }, data: { removed: true } });
    expect(await canReadPpvOrTier(a.id, outsider)).toBe(false);
  });
});

describe("saved items", () => {
  it("report whether this member saved the item", async () => {
    const status = async (u: User) => (await (await socialHandler(ctx(u, "GET", `saved/status?targetType=EVENT&targetId=${eventId}`)))!.json()).saved;
    expect(await status(member)).toBe(false);
    await socialHandler(ctx(member, "POST", "saved/toggle", { targetType: "EVENT", targetId: eventId, saved: true }));
    expect(await status(member)).toBe(true);
    expect(await status(outsider)).toBe(false);
  });
});

describe("city and people results", () => {
  it("count only upcoming public events and communities that still exist", async () => {
    await community("visible", "PUBLIC");
    await community("deleted", "PUBLIC", { removed: true });
    const body = await (await geoHandler(ctx(null, "GET", `cities/${TAG}-city`)))!.json();
    expect(body._count.events).toBe(1);
    expect(body._count.communities).toBe(await db.community.count({ where: { cityId, removed: false, visibility: "PUBLIC" } }));
    const found = await (await searchHandler(ctx(null, "GET", `search?q=${TAG}&type=cities`)))!.json();
    expect(found.results.cities[0]).toMatchObject({ eventCount: 1, venueCount: 0 });
  });
  it("link a person only when they have a public page", async () => {
    await db.userProfile.create({ data: { userId: outsider.id, showInGoTogether: true } });
    await db.creatorProfile.create({ data: { userId: creator.id, category: "Music", consentAcceptedAt: new Date() } });
    const body = await (await searchHandler(ctx(member, "GET", `search?q=${TAG}&type=people`)))!.json();
    const href = Object.fromEntries(body.results.people.map((p: { id: string; href: string | null }) => [p.id, p.href]));
    expect(href[outsider.id]).toBeNull();
    expect(href[creator.id]).toBe(`/${creator.username}`);
  });
});

describe("dating client", () => {
  it("opens the step named in the link and falls back to the saved one", () => {
    expect(startStep("10", 2)).toBe(10);
    expect(startStep(null, 4)).toBe(4);
    expect(startStep("99", 4)).toBe(12);
    expect(startStep("x", 13)).toBe(12);
  });
  it("sends a body with DELETE, because the service rejects an empty JSON request", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response('{"ok":true}', { headers: { "content-type": "application/json" } }));
    await remove("/users/x/block");
    expect(f.mock.calls[0][1]).toMatchObject({ method: "DELETE", body: "{}" });
  });
});

describe("dates and numbers in components", () => {
  it("always name a locale, so server and browser print the same text", () => {
    const bad: string[] = [];
    for (const f of readdirSync("src/components", { recursive: true }) as string[]) {
      if (!/\.tsx?$/.test(f)) continue;
      const src = readFileSync(path.join("src/components", f), "utf8");
      for (const m of src.matchAll(/(toLocale(?:Date|Time)?String|Intl\.(?:DateTime|Number)Format)\(\s*(\)(?!\.resolvedOptions)|undefined|\[\]|"en")/g)) bad.push(`${f}: ${m[0]}`);
    }
    expect(bad).toEqual([]);
  });
});
