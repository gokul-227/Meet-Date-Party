// DB integration: the admin-configured blocked-terms list applies to member text that others see.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";

const TOKEN = "btm-" + Math.random().toString(36).slice(2);
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "fo_session" ? { value: TOKEN } : undefined), set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
vi.mock("@/lib/security", async (orig) => ({ ...(await orig<typeof import("@/lib/security")>()), checkOrigin: () => {} }));
import { db } from "@/lib/db";
import { hash, HttpError } from "@/lib/security";
import { POST } from "@/app/api/[...path]/route";
import type { Ctx } from "@/lib/discovery/http";
import { eventsHandler } from "@/lib/discovery/handlers/events";
import { outingsHandler } from "@/lib/discovery/handlers/outings";
import { communitiesHandler } from "@/lib/discovery/handlers/communities";
import { socialHandler } from "@/lib/discovery/handlers/social";

const TAG = "btm" + Math.random().toString(36).slice(2, 8);
const BAD = `zzbad${TAG}`;
let me: User;
let citySlug = "", hadSetting: unknown = undefined;
async function call(h: typeof eventsHandler, route: string, data: unknown) {
  const url = new URL("http://localhost/api/" + route);
  const req = new Request(url, { method: "POST", body: JSON.stringify(data), headers: { "content-type": "application/json" } });
  const path = route.split("/");
  try {
    const r = await h({ req, method: "POST", path, route, url, user: me } as Ctx);
    return r!.status;
  } catch (e) {
    if (e instanceof HttpError) return e.status;
    throw e;
  }
}
const legacy = async (path: string, body: unknown) =>
  (await POST(new Request("http://localhost/api/" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), { params: Promise.resolve({ path: path.split("/") }) })).status;

beforeAll(async () => {
  me = await db.user.create({ data: { email: `${TAG}@example.test`, username: TAG, name: "Term Tester", ageConfirmedAt: new Date(), emailVerifiedAt: new Date() } });
  await db.session.create({ data: { tokenHash: hash(TOKEN), userId: me.id, expiresAt: new Date(Date.now() + 3600_000) } });
  const city = (await db.city.findFirst({ select: { slug: true } })) ?? (await db.city.create({ data: { slug: `${TAG}-city`, name: "T", asciiName: "T", countryCode: (await db.country.upsert({ where: { code: "XT" }, create: { code: "XT", name: "Test" }, update: {} })).code, lat: 0, lng: 0, timezone: "UTC" } }));
  citySlug = city.slug;
  hadSetting = (await db.platformSetting.findUnique({ where: { key: "moderation.blockedTerms" } }))?.value;
  await db.platformSetting.upsert({ where: { key: "moderation.blockedTerms" }, create: { key: "moderation.blockedTerms", value: [BAD] }, update: { value: [BAD] } });
});
afterAll(async () => {
  if (hadSetting === undefined) await db.platformSetting.deleteMany({ where: { key: "moderation.blockedTerms" } });
  else await db.platformSetting.update({ where: { key: "moderation.blockedTerms" }, data: { value: hadSetting as never } });
  await db.conversation.deleteMany({ where: { participants: { some: { userId: me.id } } } });
  await db.outing.deleteMany({ where: { hostId: me.id } });
  await db.event.deleteMany({ where: { createdById: me.id } });
  await db.communityMember.deleteMany({ where: { userId: me.id } });
  await db.community.deleteMany({ where: { ownerId: me.id } });
  await db.auditLog.deleteMany({ where: { actorId: me.id } });
  await db.user.delete({ where: { id: me.id } });
  await db.rateLimit.deleteMany({ where: { key: { contains: me.id } } });
  await db.$disconnect();
});

describe("blocked terms", () => {
  const start = () => new Date(Date.now() + 86400_000).toISOString();
  it("refuse events, outings, communities, stories and profile text that contains them", async () => {
    expect(await call(eventsHandler, "events", { title: `Party ${BAD}`, category: "techno", startsAt: start(), city: citySlug })).toBe(400);
    expect(await call(outingsHandler, "outings", { kind: "GROUP_OUTING", title: "Drinks", description: `come ${BAD}`, citySlug, startsAt: start() })).toBe(400);
    expect(await call(communitiesHandler, "communities", { name: `Club ${BAD}`, category: "SOCIAL" })).toBe(400);
    expect(await call(socialHandler, "stories", { text: BAD })).toBe(400);
    expect(await call(socialHandler, "profile/me", { headline: `I am ${BAD}` })).toBe(400);
    expect(await legacy("settings", { name: `Name ${BAD}`, username: TAG, emailNotifications: true, allowMessages: true, privateProfile: false })).toBe(400);
  });
  it("still accept clean text", async () => {
    expect(await call(outingsHandler, "outings", { kind: "GROUP_OUTING", title: "Drinks", description: "come along", citySlug, startsAt: start() })).toBe(201);
    expect(await call(socialHandler, "profile/me", { headline: "hello there" })).toBe(200);
  });
});
