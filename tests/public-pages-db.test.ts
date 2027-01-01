// What signed-out visitors and search engines get from the public pages: titles, index rules, structured data,
// share cards, and the first HTML that keeps pages from jumping.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/security", async (orig) => ({ ...(await orig<typeof import("@/lib/security")>()), checkOrigin: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ has: () => false, get: () => undefined, getAll: () => [] }), headers: async () => new Headers() }));

import robots from "@/app/robots";
import { THEME_SCRIPT } from "@/components/ui/theme-script";
import { BAR_DISMISS_KEY, DISMISS_MS } from "@/lib/auth-gate/intent";
import { db } from "@/lib/db";
import { gateHandler } from "@/lib/discovery/handlers/gate";
import { prefetchCreatorPage, prefetchDiscovery } from "@/lib/discovery/prefetch-server";
import { ogCard } from "@/lib/og-cards";
import { communityJsonLd, creatorJsonLd, discoveryMetadata, NOINDEX } from "@/lib/seo";

const TAG = "pubpage" + Math.random().toString(36).slice(2, 8);
let userId = "", cityId = "", countryCode = "";

beforeAll(async () => {
  const country = (await db.country.findFirst()) ?? (await db.country.create({ data: { code: "XJ", name: TAG } }));
  countryCode = country.code;
  const city = await db.city.create({ data: { slug: TAG, name: "Smallville", asciiName: TAG, countryCode, timezone: "Europe/Berlin", lat: 1, lng: 1 } as never });
  cityId = city.id;
  const user = await db.user.create({
    data: {
      email: `${TAG}@example.test`, username: TAG, name: "Ina Painter", role: "CREATOR", ageConfirmedAt: new Date(), emailVerifiedAt: new Date(),
      creator: { create: { bio: "I paint </script> harbours.", category: "Art & design", monthlyPriceCents: 0, verification: "APPROVED", consentAcceptedAt: new Date() } },
    } as never,
  });
  userId = user.id;
  await db.event.create({ data: { slug: TAG, title: `${TAG} night`, cityId, startsAt: new Date(Date.now() + 2 * 864e5), timezone: "Europe/Berlin", category: "techno", description: "", venueName: "Hall" } as never });
});
afterAll(async () => {
  await db.event.deleteMany({ where: { cityId } });
  await db.city.deleteMany({ where: { id: cityId } });
  await db.user.deleteMany({ where: { id: userId } });
});

describe("titles and index rules", () => {
  it("keeps search results and the members-only video page out of the index, but follows their links", async () => {
    for (const path of [["discover", "search"], ["videos"]]) {
      const m = await discoveryMetadata(path);
      expect(m).toMatchObject({ robots: { index: false, follow: true }, alternates: { canonical: "/" + path.join("/") } });
    }
  });
  it("never names the home page as the original of a private page", () => {
    expect(NOINDEX.alternates).toEqual({ canonical: null });
  });
  it("counts one event and no venues in plain English", async () => {
    const m = (await discoveryMetadata(["cities", TAG])) as { description: string };
    expect(m.description).toMatch(/^1 upcoming event and 0 venues in Smallville/);
  });
  it("opens only the two landing pages of Dating and Go Together to crawlers", () => {
    const [rules, bulk] = robots().rules as { userAgent: string | string[]; allow: string[]; disallow: string[] }[];
    expect(rules.userAgent).toBe("*");
    expect(rules.disallow).not.toContain("/events/");
    expect(bulk.disallow).toEqual([...rules.disallow, "/events/"]);
    for (const name of ["Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User"]) expect(bulk.userAgent).not.toContain(name);
    expect(rules.allow).toEqual(expect.arrayContaining(["/dating$", "/go-together$"]));
    expect(rules.disallow).toEqual(expect.arrayContaining(["/dating", "/go-together", "/outings"]));
  });
});

describe("creator pages", () => {
  it("describes the creator with public facts only", async () => {
    const ld = (await creatorJsonLd(TAG))!;
    expect(ld["@graph"][0]).toMatchObject({ "@type": "ProfilePage", mainEntity: { "@type": "Person", name: "Ina Painter", alternateName: TAG } });
    expect(JSON.stringify(ld)).not.toContain("@example.test");
    expect(await creatorJsonLd(TAG + "x")).toBeNull();
  });
  it("draws a share card with the name, and the general card for an unknown name", async () => {
    expect(await ogCard(["creator", TAG])).toMatchObject({ title: "Ina Painter", lines: [`@${TAG}`] });
    expect((await ogCard(["creator", TAG + "x"])).title).toBe((await ogCard(["nothing"])).title);
  });
  it("puts the profile in the first HTML for visitors", async () => {
    const page = await prefetchCreatorPage(`/${TAG}`);
    expect(page?.profile?.creator).toMatchObject({ username: TAG, name: "Ina Painter" });
    expect(await prefetchCreatorPage(`/${TAG}x`)).toBeUndefined();
  });
});

it("lists club nights from every city until the visitor chooses one", async () => {
  const { data } = await prefetchDiscovery(["nightlife"], "");
  const [list] = Object.values(data) as { items: { category: string }[] }[];
  expect(list.items.length).toBeGreaterThan(0);
  expect(list.items.every((e) => ["techno", "dj-night", "nightlife"].includes(e.category))).toBe(true);
});

it("names the group, not its members, in a community's structured data", () => {
  const ld = communityJsonLd({ slug: "walkers", name: "Walkers", description: "We walk.", city: { name: "Berlin" } });
  expect(ld["@graph"][0]).toMatchObject({ "@type": "CollectionPage", about: { "@type": "Organization", name: "Walkers", areaServed: "Berlin" } });
});

it("skips counting a busy address quietly instead of failing in the visitor's browser", async () => {
  const start = new Date();
  // A new address per run, so the hourly limit of an earlier run does not count here.
  const ip = `2001:db8:${Math.floor(Math.random() * 65536).toString(16)}:${Math.floor(Math.random() * 65536).toString(16)}::7`;
  const call = () => {
    const url = new URL("http://localhost/api/gate-events");
    const req = new Request(url, { method: "POST", headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Firefox/133.0", "x-forwarded-for": ip, "cf-connecting-ip": ip }, body: JSON.stringify({ type: "prompt_shown", action: "other", path: `/${TAG}` }) });
    return gateHandler({ req, method: "POST", path: ["gate-events"], route: "gate-events", url, user: null } as never);
  };
  for (let i = 0; i < 123; i++) expect((await call())!.status).toBe(202);
  const where = { createdAt: { gte: start }, action: "other", type: "prompt_shown" };
  const rows = await db.gateEvent.count({ where });
  expect(rows).toBeGreaterThan(0);
  expect(await db.gateEvent.count({ where: { ...where, path: { not: "" } } })).toBe(0);
  expect(rows).toBeLessThanOrEqual(120);
  await db.gateEvent.deleteMany({ where });
});

describe("nothing moves after the first paint", () => {
  it("links the layout styles of the lazily loaded screens from the route itself", () => {
    const page = readFileSync("src/app/[[...slug]]/page.tsx", "utf8");
    for (const css of ["discovery-discover.css", "detail-pages.css", "hubs.css", "landing.css", "pages.css", "account.css"]) expect(page).toContain(css);
  });
  it("hides a join bar dismissed in the last 24 hours before the page is painted", () => {
    const run = (at: number | null, seen: string[] = ["/events/a"], path = "/venues/b") => {
      const attrs: Record<string, string> = {};
      const doc = { documentElement: { setAttribute: (k: string, v: string) => void (attrs[k] = v), getAttribute: (k: string) => attrs[k] ?? null, removeAttribute: (k: string) => void delete attrs[k] } };
      const store = { getItem: (k: string) => (k === BAR_DISMISS_KEY && at !== null ? String(at) : null) };
      const session = { getItem: () => JSON.stringify(seen) };
      new Function("document", "matchMedia", "localStorage", "addEventListener", "sessionStorage", "location", THEME_SCRIPT)(
        doc, () => ({ matches: false, addEventListener() {} }), store, () => {}, session, { pathname: path });
      return attrs["data-join-bar"];
    };
    expect(run(Date.now() - 1000)).toBe("off");
    expect(run(Date.now() - DISMISS_MS - 1000)).toBeUndefined();
    expect(run(null)).toBeUndefined();
    // Not before the second detail page of the session.
    expect(run(null, [], "/events/a")).toBe("off");
    expect(run(null, ["/events/a"], "/events/a")).toBe("off");
    expect(run(null, ["/events/a"], "/events/new")).toBe("off");
  });
});

it("names each staff console section in the tab and keeps it out of the index", async () => {
  const { generateMetadata } = await import("@/app/[[...slug]]/page");
  const meta = await generateMetadata({ params: Promise.resolve({ slug: ["admin", "users"] }) });
  expect(meta.title).toBe("People · Admin");
  expect(meta.robots).toEqual(NOINDEX.robots);
  const overview = await generateMetadata({ params: Promise.resolve({ slug: ["admin"] }) });
  expect(overview.title).toBe("Admin");
});
