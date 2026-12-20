// Share cards: only public facts, no names of members, small counts left out. Draws every card kind once.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createElement } from "react";
import { SkylineArt, TopicArt } from "@/components/artwork/scenes";
import { db } from "@/lib/db";
import { countText, GENERIC, ogCard } from "@/lib/og-cards";
import { svgDataUri } from "@/lib/svg-string";
import { GET } from "@/app/og/[...path]/route";

const TAG = "ogtest" + Math.random().toString(36).slice(2, 8);
const soon = new Date(Date.now() + 2 * 86_400_000);
let host = "", city = "", outing = "", hiddenOuting = "";
beforeAll(async () => {
  await db.country.upsert({ where: { code: "XO" }, create: { code: "XO", name: "Ogland" }, update: {} });
  city = (await db.city.create({ data: { slug: `${TAG}-city`, name: "Ogtown", asciiName: "Ogtown", countryCode: "XO", lat: 0, lng: 0, timezone: "Europe/Berlin" } })).id;
  host = (await db.user.create({ data: { email: `${TAG}@example.test`, username: TAG, name: "Hostname Secret", ageConfirmedAt: new Date() } })).id;
  const ev = (slug: string, o = {}) => db.event.create({ data: { slug: `${TAG}-${slug}`, title: `Title ${slug}`, category: "concert", startsAt: soon, timezone: "Europe/Berlin", cityId: city, ...o } });
  await ev("open");
  await ev("private", { visibility: "PRIVATE" });
  await ev("unlisted", { visibility: "UNLISTED" });
  await ev("adult", { isAdult: true });
  await ev("draft", { status: "DRAFT" });
  await ev("off", { status: "CANCELED" });
  await db.community.create({ data: { slug: `${TAG}-c`, name: "Og Club", category: "MUSIC", ownerId: host, memberCount: 2 } });
  await db.community.create({ data: { slug: `${TAG}-p`, name: "Secret Club", category: "MUSIC", ownerId: host, visibility: "PRIVATE" } });
  const o = { hostId: host, kind: "GROUP_OUTING" as const, title: "Picnic", cityId: city, startsAt: soon };
  outing = (await db.outing.create({ data: o })).id;
  hiddenOuting = (await db.outing.create({ data: { ...o, title: "Hidden picnic", visibility: "INVITE_ONLY" } })).id;
});
afterAll(async () => {
  await db.outing.deleteMany({ where: { hostId: host } });
  await db.community.deleteMany({ where: { ownerId: host } });
  await db.event.deleteMany({ where: { cityId: city } });
  await db.user.deleteMany({ where: { id: host } });
  await db.city.deleteMany({ where: { id: city } });
  await db.country.deleteMany({ where: { code: "XO" } });
});

describe("share card contents", () => {
  it("describes public events with their local date, and nothing else", async () => {
    const c = await ogCard(["event", `${TAG}-open`]);
    expect(c).toMatchObject({ title: "Title open", kicker: "Concert in Ogtown", art: { type: "topic", topic: "MUSIC" } });
    expect(c.date?.day).toBe(new Intl.DateTimeFormat("en-GB", { day: "numeric", timeZone: "Europe/Berlin" }).format(soon));
    expect((await ogCard(["event", `${TAG}-off`])).lines).toEqual(["Cancelled"]);
    for (const s of ["private", "unlisted", "adult", "draft", "missing"]) expect(await ogCard(["event", `${TAG}-${s}`]), s).toEqual(GENERIC);
  });
  it("never names a person on an outing card and hides invite-only outings", async () => {
    const c = await ogCard(["outing", outing]);
    expect(c).toMatchObject({ title: "Picnic", kicker: "Outing in Ogtown", ttl: 600 });
    expect(JSON.stringify(c)).not.toMatch(/Secret|ogtest/);
    expect(await ogCard(["outing", hiddenOuting])).toEqual(GENERIC);
  });
  it("leaves small counts out", async () => {
    expect((await ogCard(["community", `${TAG}-c`])).lines).toEqual(["New community, open to join"]);
    expect(await ogCard(["community", `${TAG}-p`])).toEqual(GENERIC);
    expect((await ogCard(["city", `${TAG}-city`])).lines.join()).not.toMatch(/\d/);
    expect(countText(2, "upcoming events")).toBe("Upcoming events");
    expect(countText(20, "upcoming events", "", 20)).toBe("20+ upcoming events");
  });
  it("falls back to the site card for unknown paths, also for object keys", async () => {
    for (const p of [["nope"], ["page", "constructor"], ["ideas", "nowhere"], []]) expect(await ogCard(p)).toEqual(GENERIC);
  });
});

describe("drawing", () => {
  it("serialises the site's own art without leaving a component behind", () => {
    const svg = Buffer.from(svgDataUri(createElement(TopicArt, { topic: "AI" }), 10, 10).split(",")[1], "base64").toString();
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="10" height="10"/);
    expect(svg).toContain("stroke-width=");
    expect(svg).toContain("viewBox=");
    expect(svg).not.toMatch(/\[object|undefined|function|className/);
    expect(svgDataUri(createElement(SkylineArt, { seed: "x" }), 1, 1)).toBe(svgDataUri(createElement(SkylineArt, { seed: "x" }), 1, 1));
  });
  it("returns a PNG for a dated card and for a malformed path", async () => {
    for (const path of [["outing", outing], ["join"], ["event", "%E0%A4%A"]]) {
      const r = await GET(new Request("http://localhost/og"), { params: Promise.resolve({ path }) });
      expect(r.headers.get("content-type")).toBe("image/png");
      expect(new Uint8Array(await r.arrayBuffer()).slice(1, 4)).toEqual(new Uint8Array([80, 78, 71]));
    }
  });
});
