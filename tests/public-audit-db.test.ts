// DB integration: what the public pages tell a visitor without an account (titles, names, descriptions, usernames).
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";

let current: User | null = null;
vi.mock("@/lib/security", async (orig) => {
  const real = await orig<typeof import("@/lib/security")>();
  return { ...real, checkOrigin: () => {}, viewer: async () => current, requireUser: async () => current, pendingViewer: async () => current };
});
import { db } from "@/lib/db";
import { POST } from "@/app/api/[...path]/route";
import { outingsHandler } from "@/lib/discovery/handlers/outings";
import { creatorMetadata, discoveryMetadata } from "@/lib/seo";

const TAG = "pubaudit" + Math.random().toString(36).slice(2, 8);
let city: { id: string; slug: string }, host: User, guest: User, outingId: string;
const mk = (n: string) =>
  db.user.create({ data: { email: `${TAG}_${n}@example.test`, username: `${TAG}_${n}`, name: `Anna${n} Secretname`, ageConfirmedAt: new Date(), emailVerifiedAt: new Date() } });
const event = (n: string, extra: object) =>
  db.event.create({ data: { slug: `${TAG}-${n}`, title: `Hidden party ${n}`, cityId: city.id, startsAt: new Date(Date.now() + 864e5), timezone: "Europe/Berlin", category: "PARTY", description: "", ...extra } as never });
const outing = async (route: string, user: User | null) => {
  const url = new URL("http://localhost/api/" + route);
  const r = await outingsHandler({ req: new Request(url), method: "GET", path: url.pathname.slice(5).split("/"), route: url.pathname.slice(5), url, user });
  return r!.json();
};
const settings = (user: User, username: string) => {
  current = user;
  return POST(
    new Request("http://localhost/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Anna Example", username, emailNotifications: true, allowMessages: true, privateProfile: false }) }),
    { params: Promise.resolve({ path: ["settings"] }) },
  );
};

beforeAll(async () => {
  const country = (await db.country.findFirst()) ?? (await db.country.create({ data: { code: "XJ", name: TAG } }));
  city = await db.city.create({ data: { slug: TAG, name: TAG, asciiName: TAG, countryCode: country.code, timezone: "Europe/Berlin", lat: 1, lng: 1 } as never });
  host = await mk("host");
  guest = await mk("guest");
  const o = await db.outing.create({
    data: { hostId: host.id, cityId: city.id, kind: "GROUP_OUTING", title: `${TAG} walk`, description: "", startsAt: new Date(Date.now() + 864e5), maxSize: 4, visibility: "PUBLIC", members: { create: { userId: guest.id, status: "ACCEPTED" } } } as never,
  });
  outingId = o.id;
});
afterAll(async () => {
  await db.outing.deleteMany({ where: { cityId: city.id } });
  await db.event.deleteMany({ where: { cityId: city.id } });
  await db.community.deleteMany({ where: { slug: { startsWith: TAG } } });
  await db.city.deleteMany({ where: { id: city.id } });
  await db.user.deleteMany({ where: { username: { startsWith: TAG } } });
});

describe("outings for visitors without an account", () => {
  it("shows how many are going, never who", async () => {
    const o = await outing(`outings/${outingId}`, null);
    expect(o).toMatchObject({ size: 2, members: [], host: { name: "A member", username: "", avatarId: null } });
    expect(JSON.stringify(o)).not.toContain("Secretname");
    expect(JSON.stringify(await outing(`outings?city=${TAG}`, null))).not.toContain("Secretname");
  });
  it("still shows names to members", async () => {
    const o = await outing(`outings/${outingId}`, guest);
    expect(o.host.name).toBe("Annahost Secretname");
    expect(o.members).toHaveLength(1);
  });
});

describe("page titles and descriptions", () => {
  it("does not put a private or draft event's title in the page title", async () => {
    await event("private", { visibility: "PRIVATE", status: "PUBLISHED" });
    await event("draft", { visibility: "PUBLIC", status: "DRAFT" });
    for (const n of ["private", "draft"]) {
      const m = await discoveryMetadata(["events", `${TAG}-${n}`]);
      expect(m).toMatchObject({ title: "Event", robots: { index: false } });
      expect(JSON.stringify(m)).not.toContain("Hidden party");
    }
  });
  it("adds the facts to a one-line community description", async () => {
    await db.community.create({ data: { slug: TAG, name: "Jazz Walks", description: "Short and sweet", category: "MUSIC", visibility: "PUBLIC", cityId: city.id, ownerId: host.id } as never });
    const m = (await discoveryMetadata(["communities", TAG])) as { description: string };
    expect(m.description).toBe(`Short and sweet. Jazz Walks: a music community in ${TAG} on Meet-Date-Party.`);
  });
});

describe("creator page titles", () => {
  it("names a public creator and says nothing about a suspended or unknown one", async () => {
    const u = await mk("creator");
    await db.user.update({ where: { id: u.id }, data: { role: "CREATOR" } });
    await db.creatorProfile.create({ data: { userId: u.id, bio: "Street photos.", category: "Photography", consentAcceptedAt: new Date() } as never });
    const m = (await creatorMetadata(u.username))!;
    expect(m.description).toBe("Annacreator Secretname, photography creator on Meet-Date-Party. Street photos.");
    expect(JSON.stringify(m.title)).toContain("Annacreator Secretname");
    await db.user.update({ where: { id: u.id }, data: { suspended: true } });
    expect(await creatorMetadata(u.username)).toBeNull();
    expect(await creatorMetadata(`${TAG}_nobody`)).toBeNull();
  });
});

describe("username in settings", () => {
  it("refuses a page name, but a member who already has one can save other settings", async () => {
    expect((await settings(guest, "ideas")).status).toBe(400);
    const taken = await db.user.findUnique({ where: { username: "impressum" } });
    if (taken) return;
    const u = await db.user.create({ data: { email: `${TAG}_old@example.test`, username: "impressum", name: "Old Name", ageConfirmedAt: new Date(), emailVerifiedAt: new Date() } });
    const r = await settings(u, "impressum");
    await db.user.delete({ where: { id: u.id } });
    expect(r.status).toBe(200);
  });
});
