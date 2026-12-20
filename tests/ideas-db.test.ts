// DB integration: which listings reach /ideas, and which cities are indexable (hub, sitemap, robots tag share one rule).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ideaSitemapEntries, loadCityIdeas, readyIdeaCities } from "@/lib/ideas-server";

const TAG = "ideastest" + Math.random().toString(36).slice(2, 8);
const rich = `${TAG}-rich`;
const thin = `${TAG}-thin`;
let madeCountry = false;

beforeAll(async () => {
  if (!(await db.country.findUnique({ where: { code: "XI" } }))) {
    await db.country.create({ data: { code: "XI", name: TAG } });
    madeCountry = true;
  }
  const at = (d: number) => new Date(Date.now() + d * 86_400_000);
  for (const slug of [rich, thin]) {
    const city = await db.city.create({ data: { slug, name: slug, asciiName: slug, countryCode: "XI", lat: 0, lng: 0, timezone: "UTC" } });
    const cats = slug === rich ? ["concert", "art", "film", "theatre", "workshop", "sports", "social"] : ["concert"];
    const base = { timezone: "UTC", cityId: city.id };
    for (const [i, category] of cats.entries())
      await db.event.create({ data: { ...base, slug: `${slug}-${i}`, title: `Open ${category}`, category, startsAt: at(i + 1) } });
    const hidden = { ...base, category: "concert", startsAt: at(1) };
    await db.event.create({ data: { ...hidden, slug: `${slug}-private`, title: "Hidden private", visibility: "PRIVATE" } });
    await db.event.create({ data: { ...hidden, slug: `${slug}-adult`, title: "Hidden adult", isAdult: true } });
    await db.event.create({ data: { ...hidden, slug: `${slug}-draft`, title: "Hidden draft", status: "DRAFT" } });
    await db.event.create({ data: { ...hidden, slug: `${slug}-late`, title: "Hidden later", startsAt: at(40) } });
  }
});
afterAll(async () => {
  await db.event.deleteMany({ where: { city: { slug: { in: [rich, thin] } } } });
  await db.city.deleteMany({ where: { slug: { in: [rich, thin] } } });
  if (madeCountry) await db.country.deleteMany({ where: { code: "XI" } });
});

describe("/ideas data", () => {
  it("uses public, published, non-adult events of the next two weeks only", async () => {
    const data = (await loadCityIdeas(rich))!;
    const titles = data.ideas.flatMap((i) => i.listings.map((l) => l.title));
    expect(titles).toContain("Open concert");
    expect(titles.filter((t) => t.startsWith("Hidden"))).toEqual([]);
  });
  it("returns null for an unknown city", async () => {
    expect(await loadCityIdeas(`${TAG}-nowhere`)).toBeNull();
  });
  it("lists only cities with enough data in the hub and the sitemap", async () => {
    const ready = (await readyIdeaCities()).map((c) => c.slug);
    expect(ready).toContain(rich);
    expect(ready).not.toContain(thin);
    const locs = (await ideaSitemapEntries()).map((e) => e.loc);
    expect(locs).toContain("/ideas");
    expect(locs).toContain(`/ideas/${rich}`);
    expect(locs).not.toContain(`/ideas/${thin}`);
  });
});
