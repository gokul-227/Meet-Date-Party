// DB integration for "From around the web": a refresh with recorded examples (no network), posts deleted at the
// source disappear, staff hiding survives a refresh, 30-day retention, the public list, Discuss and Share, the block
// list and auto-hide after member reports. Skips when no database is reachable.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { User, WebFeed } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { prune, refreshFeed, resetCaches, runWebPosts, type Fetcher } from "@/lib/web-posts/import";
import { listWebPosts } from "@/lib/web-posts/read";
import { webPostsHandler } from "@/lib/discovery/handlers/web-posts";
import { reportsHandler, WEBPOST_AUTO_HIDE_REPORTS } from "@/lib/discovery/handlers/admin";
import { addWebBlock, listWebFeeds, refreshWebFeedSoon, removeWebBlock, setWebFeedEnabled, setWebPostHidden } from "@/lib/admin/web-posts";
import { buildCityIndex } from "@/lib/web-posts/filter";

const P = `wpt${Date.now().toString(36)}`;
const NOW = new Date("2027-01-01T12:00:00Z");
const fixture = (name: string) => readFileSync(`tests/fixtures/web-posts/${name}`, "utf8");
const tag = JSON.parse(fixture("mastodon-tag.json")) as { id: string; created_at: string }[];
let ready = false;
let feed: WebFeed;
const users: User[] = [];
const blocks: string[] = [];
let communityId = "";

// Fixture dates are 2026-12-31; NOW is the next day.
function fetcherFor(body: () => string, status = 200): Fetcher {
  return async (url: string) => {
    if (url.endsWith("/robots.txt")) return { status: 200, headers: new Headers(), text: "User-agent: *\nDisallow: /admin/\n" };
    if (url.endsWith("/api/v2/instance")) return { status: 200, headers: new Headers(), text: fixture("mastodon-instance.json") };
    return { status, headers: new Headers({ etag: '"v1"' }), text: status === 304 ? "" : body() };
  };
}
const cities = buildCityIndex([]);
const noBlocks = { words: [], hosts: [], authors: [] };
const actor = () => ({ id: users[0]!.id, username: users[0]!.username, role: "ADMIN" as const });
async function call(user: User | null, method: "GET" | "POST", route: string, body?: unknown) {
  const url = new URL("http://localhost/api/" + route);
  const req = new Request(url, { method, ...(body ? { body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {}) });
  try {
    const r = await (route.startsWith("reports") ? reportsHandler : webPostsHandler)({ req, method, path: url.pathname.replace("/api/", "").split("/"), route, url, user });
    return r ? { status: r.status, body: await r.json(), headers: r.headers } : { status: 0, body: null, headers: new Headers() };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, body: { error: e.message }, headers: new Headers() };
    throw e;
  }
}

beforeAll(async () => {
  try {
    await db.$queryRaw`SELECT 1 FROM "WebFeed" LIMIT 1`;
    ready = true;
  } catch (e) {
    console.warn("web-posts-db: database unavailable, skipping", (e as Error).message.slice(0, 200));
    return;
  }
  resetCaches();
  for (const n of ["a", "b", "c", "d"])
    users.push(await db.user.create({ data: { email: `${P}${n}@example.test`, username: `${P}${n}`, name: `${P} ${n}`, ageConfirmedAt: new Date(), emailVerifiedAt: new Date() } }));
  feed = await db.webFeed.create({
    data: { key: `test:${P}`, kind: "MASTODON_TAG", name: `Test ${P}`, url: `https://example.social/api/v1/timelines/tag/livemusic?limit=40&t=${P}`, topics: ["concerts"], enabled: true, maxItems: 40, attribution: "Public post on Mastodon" },
  });
  const c = await db.community.create({ data: { slug: `${P}-group`, name: `${P} group`, description: "test", category: "music", ownerId: users[1]!.id } });
  communityId = c.id;
  await db.communityMember.create({ data: { communityId, userId: users[1]!.id, status: "ACTIVE" } });
});

afterAll(async () => {
  if (!ready) return;
  await db.report.deleteMany({ where: { reporterId: { in: users.map((u) => u.id) } } });
  await db.webFeed.deleteMany({ where: { key: `test:${P}` } });
  await db.webBlock.deleteMany({ where: { id: { in: blocks } } });
  await db.post.deleteMany({ where: { authorId: { in: users.map((u) => u.id) } } });
  await db.communityMember.deleteMany({ where: { communityId } });
  await db.community.deleteMany({ where: { id: communityId } });
  await db.auditLog.deleteMany({ where: { actorId: { in: users.map((u) => u.id) } } });
  await db.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
  await db.$disconnect();
});

describe("refresh", () => {
  it("stores only what passes, with a conditional request next time", async () => {
    if (!ready) return;
    const f = fetcherFor(() => fixture("mastodon-tag.json"));
    const r = await refreshFeed(feed, { fetch: f, blocks: noBlocks, cities, now: NOW });
    expect(r).toMatchObject({ status: "OK", read: 11 });
    expect(r.kept).toBeGreaterThanOrEqual(1);
    const stored = await db.webPost.findMany({ where: { feedId: feed.id } });
    expect(stored.length).toBe(r.kept);
    expect(stored.every((p) => p.excerpt.length <= 280 && !p.url.includes("utm_"))).toBe(true);
    expect(stored.map((p) => p.url)).toContain("https://example.social/@person1/11001");
    feed = (await db.webFeed.findUniqueOrThrow({ where: { id: feed.id } }));
    expect(feed).toMatchObject({ lastStatus: "OK", etag: '"v1"', failures: 0 });

    const again = fetcherFor(() => "", 304);
    expect((await refreshFeed(feed, { fetch: again, blocks: noBlocks, cities, now: NOW })).status).toBe("NOT_MODIFIED");
  });

  it("keeps a post staff hid hidden, and drops posts the source deleted", async () => {
    if (!ready) return;
    const first = await db.webPost.findFirstOrThrow({ where: { feedId: feed.id, url: "https://example.social/@person1/11001" } });
    await setWebPostHidden(actor(), first.id, true, "test hide");
    const before = await db.webPost.count({ where: { feedId: feed.id } });
    // The source now lists everything except person 2's post (deleted there).
    const gone = tag.find((s) => s.id === "11002")!;
    const body = JSON.stringify(tag.filter((s) => s.id !== "11002"));
    const r = await refreshFeed({ ...feed, etag: "" }, { fetch: fetcherFor(() => body), blocks: noBlocks, cities, now: NOW });
    expect(r.status).toBe("OK");
    expect(await db.webPost.count({ where: { feedId: feed.id, url: { contains: `/${gone.id}` } } })).toBe(0);
    expect(await db.webPost.count({ where: { feedId: feed.id } })).toBe(before - 1);
    expect((await db.webPost.findUniqueOrThrow({ where: { id: first.id } })).hidden).toBe(true);
    await setWebPostHidden(actor(), first.id, false);
  });

  it("stops and switches a feed off when robots.txt says no", async () => {
    if (!ready) return;
    resetCaches();
    const f = (async (url: string) => ({ status: 200, headers: new Headers(), text: url.endsWith("/robots.txt") ? "User-agent: *\nDisallow: /api/\n" : "[]" })) as Fetcher;
    const other = await db.webFeed.create({ data: { key: `test:${P}:robots`, kind: "MASTODON_TAG", name: "robots", url: "https://example.social/api/v1/timelines/tag/x", enabled: true } });
    expect((await refreshFeed(other, { fetch: f, blocks: noBlocks, cities, now: NOW })).status).toBe("BLOCKED");
    expect((await db.webFeed.findUniqueOrThrow({ where: { id: other.id } })).enabled).toBe(false);
    await db.webFeed.delete({ where: { id: other.id } });
    resetCaches();
  });

  it("does nothing when switched off on the server", async () => {
    if (!ready) return;
    process.env.WEB_POSTS = "off";
    try {
      expect(await runWebPosts({ fetch: fetcherFor(() => "[]") })).toEqual({ skipped: "off", feeds: [] });
    } finally {
      delete process.env.WEB_POSTS;
    }
  });

  it("deletes posts older than 30 days", async () => {
    if (!ready) return;
    const p = await db.webPost.findFirstOrThrow({ where: { feedId: feed.id, hidden: false } });
    expect((await prune(new Date(+p.publishedAt + 31 * 86_400_000))).old).toBeGreaterThanOrEqual(1);
    expect(await db.webPost.findUnique({ where: { id: p.id } })).toBeNull();
    // Put the feed's posts back for the next tests.
    await refreshFeed({ ...feed, etag: "" }, { fetch: fetcherFor(() => fixture("mastodon-tag.json")), blocks: noBlocks, cities, now: NOW });
  });
});

describe("public list and member actions", () => {
  it("lists visible posts with their source for everyone, marked noindex", async () => {
    if (!ready) return;
    const r = await call(null, "GET", "web-posts?limit=30");
    expect(r.status).toBe(200);
    expect(r.headers.get("x-robots-tag")).toBe("noindex");
    const mine = (r.body.items as { url: string; source: { name: string } }[]).filter((i) => i.source.name === `Test ${P}`);
    expect(mine.length).toBeGreaterThan(0);
    expect(await call(null, "GET", "web-posts?city=no-such-city-xyz")).toMatchObject({ status: 200, body: { items: [] } });
  });

  it("hides the posts of a switched-off feed", async () => {
    if (!ready) return;
    await setWebFeedEnabled(actor(), feed.id, false, "test off");
    const items = await listWebPosts({ take: 29 });
    expect(items.some((i) => i.source.name === `Test ${P}`)).toBe(false);
    await setWebFeedEnabled(actor(), feed.id, true, "test on");
    await expect(refreshWebFeedSoon(actor(), feed.id)).resolves.toMatchObject({ ok: true });
    expect((await listWebFeeds()).rows.find((f) => f.id === feed.id)).toMatchObject({ enabled: true });
  });

  it("Discuss makes a normal member post that links to the original; Share needs membership", async () => {
    if (!ready) return;
    const p = await db.webPost.findFirstOrThrow({ where: { feedId: feed.id, hidden: false } });
    expect((await call(null, "POST", `web-posts/${p.id}/discuss`, { note: "hi" })).status).toBe(401);
    const d = await call(users[1]!, "POST", `web-posts/${p.id}/discuss`, { note: "Anyone going?" });
    expect(d.status).toBe(201);
    const post = await db.post.findUniqueOrThrow({ where: { id: d.body.id } });
    expect(post).toMatchObject({ authorId: users[1]!.id, visibility: "PUBLIC" });
    expect(post.body).toContain(p.url);
    expect(post.body).toContain(`From Test ${P}`);

    expect((await call(users[2]!, "POST", `web-posts/${p.id}/share`, { community: `${P}-group` })).status).toBe(403);
    const s = await call(users[1]!, "POST", `web-posts/${p.id}/share`, { community: `${P}-group`, note: "" });
    expect(s).toMatchObject({ status: 201, body: { community: { slug: `${P}-group` } } });
    expect((await db.post.findUniqueOrThrow({ where: { id: s.body.id } })).communityId).toBe(communityId);
  });

  it(`hides a post after ${WEBPOST_AUTO_HIDE_REPORTS} member reports`, async () => {
    if (!ready) return;
    const p = await db.webPost.findFirstOrThrow({ where: { feedId: feed.id, hidden: false } });
    for (const u of users.slice(1, 1 + WEBPOST_AUTO_HIDE_REPORTS)) {
      const r = await call(u, "POST", "reports-v2", { targetType: "WEBPOST", targetId: p.id, reason: "This looks like spam to me." });
      expect(r.status).toBe(201);
    }
    expect(await db.webPost.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ hidden: true });
    expect((await call(users[1]!, "POST", `web-posts/${p.id}/discuss`, {})).status).toBe(404);
  });

  it("a blocked web address removes stored posts at once, and the block can be lifted", async () => {
    if (!ready) return;
    const before = await db.webPost.count({ where: { feedId: feed.id } });
    expect(before).toBeGreaterThan(0);
    const r = await addWebBlock(actor(), { kind: "DOMAIN", value: "https://www.example.social/", note: "test" });
    blocks.push(r.id);
    expect(r.removed).toBe(before);
    expect(await db.webPost.count({ where: { feedId: feed.id } })).toBe(0);
    expect((await db.webBlock.findUniqueOrThrow({ where: { id: r.id } })).value).toBe("example.social");
    expect((await addWebBlock(actor(), { kind: "DOMAIN", value: "example.social", note: "" })).duplicate).toBe(true);
    await removeWebBlock(actor(), r.id, "test done");
  });
});
