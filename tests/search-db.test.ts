// Integration tests against the local DB for search, discover, recommendations, city aliases and 18+ posts.
// Rows use a unique prefix and are removed afterwards; existing City rows are only read.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { searchHandler } from "@/lib/discovery/handlers/search";
import { creatorHandler } from "@/lib/discovery/handlers/creator";
import { geoHandler, resolveCitySlug } from "@/lib/discovery/handlers/geo";
import { feed } from "@/lib/queries";
import { markPreview } from "@/lib/discovery/adult-content";
import type { Ctx } from "@/lib/discovery/http";

const P = `srx${Date.now().toString(36)}`;
const users: User[] = [];
const eventIds: string[] = [];
let cityId = "";
let citySlug = "";
let ready = false;

function ctx(path: string, user: User | null, data?: unknown): Ctx {
  const url = new URL("http://localhost/api/" + path);
  const req = new Request(url, data ? { method: "POST", body: JSON.stringify(data), headers: { "content-type": "application/json" } } : {});
  return { req, method: data ? "POST" : "GET", path: url.pathname.slice(5).split("/"), route: url.pathname.slice(5), url, user };
}
async function json(r: Response | null) {
  expect(r).not.toBeNull();
  return { status: r!.status, body: await r!.json() };
}

beforeAll(async () => {
  try {
    await db.$queryRaw`SELECT 1`;
  } catch (e) {
    console.warn("search-db: database unavailable, skipping", (e as Error).message.slice(0, 200));
    return;
  }
  const city = await db.city.findFirst({ orderBy: { population: "desc" }, select: { id: true, slug: true } });
  if (!city) return;
  cityId = city.id;
  citySlug = city.slug;
  for (const [n, role] of [["viewer", "SUBSCRIBER"], ["optin", "SUBSCRIBER"], ["hidden", "SUBSCRIBER"], ["blocked", "SUBSCRIBER"], ["creator", "CREATOR"]] as const) {
    users.push(
      await db.user.create({
        data: { email: `${P}${n}@example.test`, username: `${P}${n}`, name: `${P} Person ${n}`, passwordHash: "x", ageConfirmedAt: new Date(), role, emailVerifiedAt: new Date() },
      }),
    );
  }
  const [viewer, optin, , blocked] = users;
  await db.userProfile.create({ data: { userId: optin.id, showInGoTogether: true } });
  await db.userProfile.create({ data: { userId: blocked.id, openToNetworking: true } });
  await db.userBlock.create({ data: { blockerId: blocked.id, blockedId: viewer.id } });
  const soon = (h: number) => new Date(Date.now() + h * 3600_000);
  const mk = (slug: string, extra: Record<string, unknown>) =>
    db.event.create({ data: { slug: `${P}-${slug}`, title: `${P} Warehouse ${slug}`, category: "techno", startsAt: soon(48), timezone: "UTC", cityId, ...extra } });
  const pub = await mk("public", {});
  const hot = await mk("hot", { category: "ai" });
  const priv = await mk("private", { visibility: "PRIVATE" });
  const adult = await mk("adult", { isAdult: true, category: "adult" });
  const byBlocked = await mk("blockedhost", { createdById: blocked.id });
  const liked = await mk("liked", { category: "ai" });
  eventIds.push(pub.id, hot.id, priv.id, adult.id, byBlocked.id, liked.id);
  let i = 0;
  for (const u of users.slice(1, 4)) await db.eventRsvp.create({ data: { eventId: hot.id, userId: u.id, status: "GOING", ticketCode: `${P}t${i++}` } });
  await db.eventRsvp.create({ data: { eventId: liked.id, userId: viewer.id, status: "GOING", ticketCode: `${P}t${i++}` } });
  ready = true;
});

afterAll(async () => {
  if (!users.length) return;
  const ids = users.map((u) => u.id);
  await db.eventRsvp.deleteMany({ where: { eventId: { in: eventIds } } });
  await db.event.deleteMany({ where: { id: { in: eventIds } } });
  await db.auditLog.deleteMany({ where: { actorId: { in: ids } } });
  await db.post.deleteMany({ where: { authorId: { in: ids } } });
  await db.creatorProfile.deleteMany({ where: { userId: { in: ids } } });
  await db.userBlock.deleteMany({ where: { OR: [{ blockerId: { in: ids } }, { blockedId: { in: ids } }] } });
  await db.userProfile.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});

describe("global search", () => {
  it("finds public events only, hiding private, 18+ and blocked hosts", async () => {
    if (!ready) return;
    const { body } = await json(await searchHandler(ctx(`search?q=${P} Warehouse&type=events&limit=50`, users[0])));
    const titles = body.results.events.map((e: { title: string }) => e.title);
    expect(titles).toContain(`${P} Warehouse public`);
    expect(titles).not.toContain(`${P} Warehouse private`);
    expect(titles).not.toContain(`${P} Warehouse adult`);
    expect(titles).not.toContain(`${P} Warehouse blockedhost`);
  });
  it("shows 18+ events only to signed-in viewers who opt in", async () => {
    if (!ready) return;
    const anon = await json(await searchHandler(ctx(`search?q=${P} Warehouse&type=events&adult=1&limit=50`, null)));
    expect(anon.body.results.events.some((e: { isAdult: boolean }) => e.isAdult)).toBe(false);
    const opted = await json(await searchHandler(ctx(`search?q=${P} Warehouse&type=events&adult=1&limit=50`, users[0])));
    expect(opted.body.results.events.some((e: { isAdult: boolean }) => e.isAdult)).toBe(true);
  });
  it("returns only opted-in, unblocked people to signed-in viewers", async () => {
    if (!ready) return;
    const { body } = await json(await searchHandler(ctx(`search?q=${P} Person&type=people`, users[0])));
    const names = body.results.people.map((p: { username: string }) => p.username);
    expect(names).toContain(`${P}optin`);
    expect(names).not.toContain(`${P}hidden`);
    expect(names).not.toContain(`${P}blocked`); // blocked the viewer
    expect(names).not.toContain(`${P}viewer`); // never yourself
    expect(JSON.stringify(body)).not.toMatch(/"lat"|"lng"/);
    const anon = await json(await searchHandler(ctx(`search?q=${P} Person&type=people`, null)));
    expect(anon.body.results.people).toEqual([]);
    expect(anon.body.peopleRequiresSignIn).toBe(true);
  });
});

describe("discover + recommendations", () => {
  it("ranks trending by RSVP velocity and counts categories", async () => {
    if (!ready) return;
    const { body } = await json(await searchHandler(ctx(`discover?city=${citySlug}`, users[0])));
    const mine = body.trending.filter((e: { title: string }) => e.title.startsWith(P));
    expect(mine[0]?.title).toBe(`${P} Warehouse hot`);
    expect(body.categories.find((c: { slug: string }) => c.slug === "ai").count).toBeGreaterThanOrEqual(2);
    expect(body.categories.some((c: { slug: string }) => c.slug === "adult")).toBe(false);
  });
  it("recommends events in RSVPed categories, excluding ones already RSVPed", async () => {
    if (!ready) return;
    const { body } = await json(await searchHandler(ctx(`recommendations?city=${citySlug}&limit=30`, users[0])));
    expect(body.basedOn.map((b: { slug: string }) => b.slug)).toContain("ai");
    const titles = body.items.map((e: { title: string }) => e.title);
    expect(titles).toContain(`${P} Warehouse hot`);
    expect(titles).not.toContain(`${P} Warehouse liked`);
    expect(body.items.every((e: { isAdult: boolean }) => !e.isAdult)).toBe(true);
  });
  it("requires sign-in for recommendations", async () => {
    await expect(searchHandler(ctx("recommendations", null))).rejects.toThrow(/sign in/i);
  });
});

describe("readable city slugs", () => {
  it("resolves aliases and diacritics to canonical slugs that exist", async () => {
    if (!ready) return;
    const zurich = await db.city.findUnique({ where: { slug: "zuerich-ch" } });
    if (zurich) {
      expect(await resolveCitySlug("zurich-ch")).toBe("zuerich-ch");
      expect(await resolveCitySlug("z%C3%BCrich-ch")).toBe("zuerich-ch");
      const { body } = await json(await geoHandler(ctx("cities/zurich-ch", null)));
      expect(body.slug).toBe("zuerich-ch");
      expect(body.redirectTo).toBe("/cities/zuerich-ch");
    }
    if (await db.city.findUnique({ where: { slug: "koeln-de" } })) expect(await resolveCitySlug("cologne-de")).toBe("koeln-de");
    if (await db.city.findUnique({ where: { slug: "vienna-at" } })) expect(await resolveCitySlug("wien-at")).toBe("vienna-at");
    expect(await resolveCitySlug(citySlug)).toBe(citySlug);
    expect(await resolveCitySlug("no-such-place-zz")).toBeNull();
  });
});

describe("18+ creator posts are never monetizable", () => {
  it("rejects PPV and tier on explicit posts and age-gates them in the feed", async () => {
    if (!ready) return;
    const creator = users[4];
    const viewer = users[0];
    const post = await db.post.create({ data: { authorId: creator.id, body: "explicit body", preview: markPreview("teaser", true), consentConfirmed: true } });
    const price = await creatorHandler(ctx(`ppv/${post.id}/price`, creator, { priceCents: 500 })).catch((e) => e);
    expect(String(price.message)).toMatch(/pay-per-view/);
    const tier = await db.membershipTier.create({ data: { creatorId: creator.id, name: `${P} tier`, priceCents: 900 } });
    const assign = await creatorHandler(ctx("tiers/assign", creator, { postId: post.id, tierId: tier.id })).catch((e) => e);
    expect(String(assign.message)).toMatch(/tier/);
    await db.membershipTier.delete({ where: { id: tier.id } });
    expect((await db.post.findUniqueOrThrow({ where: { id: post.id } })).ppvPriceCents).toBeNull();

    const gated = (await feed(viewer, { author: creator.username })).items.find((p) => p.id === post.id)!;
    expect(gated.ageGated).toBe(true);
    expect(gated.body).toBeNull();
    expect(gated.preview).toBe("teaser");
    const anon = (await feed(null, { author: creator.username, adult: true })).items.find((p) => p.id === post.id)!;
    expect(anon.body).toBeNull();
    const opened = (await feed(viewer, { author: creator.username, adult: true })).items.find((p) => p.id === post.id)!;
    expect(opened.body).toBe("explicit body");
    expect(opened.explicit).toBe(true);
  });
  it("keeps community posts out of the legacy feed", async () => {
    if (!ready) return;
    const creator = users[4];
    const community = await db.community.create({ data: { slug: `${P}-c`, name: `${P} c`, category: "SOCIAL", ownerId: creator.id } });
    const post = await db.post.create({ data: { authorId: creator.id, body: "members only", preview: "m", consentConfirmed: true, communityId: community.id } });
    const items = (await feed(users[0], { author: creator.username })).items;
    expect(items.some((p) => p.id === post.id)).toBe(false);
    await db.post.delete({ where: { id: post.id } });
    await db.community.delete({ where: { id: community.id } });
  });
});
