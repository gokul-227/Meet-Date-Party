// The city selector defaults to the member's home city: the server lookup and the payload the browser uses.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { homeCityOf } from "@/lib/home-city";
import { socialHandler } from "@/lib/discovery/handlers/social";
import type { Ctx } from "@/lib/discovery/http";

const TAG = "homecity" + Math.random().toString(36).slice(2, 8);
let user: User;
let city: { id: string; slug: string };

beforeAll(async () => {
  await db.country.upsert({ where: { code: "XH" }, create: { code: "XH", name: "Homeland" }, update: {} });
  city = await db.city.create({ data: { slug: `${TAG}-xh`, name: "Homeville", asciiName: "Homeville", countryCode: "XH", lat: 10, lng: 20, timezone: "Europe/Berlin" } });
  user = await db.user.create({ data: { email: `${TAG}@example.test`, username: TAG, name: "Home", ageConfirmedAt: new Date(), emailVerifiedAt: new Date() } });
});
afterAll(async () => {
  await db.user.delete({ where: { id: user.id } });
  await db.city.delete({ where: { id: city.id } });
  await db.country.deleteMany({ where: { code: "XH", cities: { none: {} } } });
});

describe("home city default", () => {
  it("is empty until the member sets one", async () => {
    expect(await homeCityOf(user.id)).toBeNull();
  });
  it("carries everything the selector stores", async () => {
    await db.userProfile.create({ data: { userId: user.id, homeCityId: city.id } });
    const expected = { slug: city.slug, name: "Homeville", countryCode: "XH", lat: 10, lng: 20, timezone: "Europe/Berlin" };
    expect(await homeCityOf(user.id)).toEqual(expected);
    const url = new URL("http://localhost/api/profile/me");
    const res = await socialHandler({ req: new Request(url), method: "GET", path: ["profile", "me"], route: "profile/me", url, user } as Ctx);
    expect((await res!.json()).homeCity).toEqual(expected);
  });
});
