import { describe, expect, it, vi } from "vitest";
import { edgeCacheControl, isPublicCacheablePath, PUBLIC_HTML_CACHE } from "@/lib/edge-cache";
import { TtlCache } from "@/lib/ttl-cache";
import { runtimeDatabaseUrl } from "@/lib/db";
import { readCapped } from "@/lib/aggregation/http";

const anon = { method: "GET", hasSessionCookie: false, isRouterRequest: false, isAdminHost: false };

describe("edge cache policy", () => {
  it("caches anonymous public pages", () => {
    for (const p of ["/", "/events", "/events/knock2-mhv81g", "/cities/berlin-de", "/things-to-do/berlin-de/comedy", "/venues/x", "/privacy", "/ideas", "/ideas/berlin-de"])
      expect(edgeCacheControl({ ...anon, pathname: p }), p).toBe(PUBLIC_HTML_CACHE);
  });
  it("never caches signed-in, router, admin, non-GET or private pages", () => {
    expect(edgeCacheControl({ ...anon, pathname: "/events", hasSessionCookie: true })).toBeNull();
    expect(edgeCacheControl({ ...anon, pathname: "/events", isRouterRequest: true })).toBeNull();
    expect(edgeCacheControl({ ...anon, pathname: "/events", isAdminHost: true })).toBeNull();
    expect(edgeCacheControl({ ...anon, pathname: "/events", method: "POST" })).toBeNull();
    for (const p of ["/home", "/login", "/events/new", "/events/x/manage", "/events/tickets", "/organizers/x/dashboard", "/admin", "/saved", "/dating/discover", "/api/events"])
      expect(isPublicCacheablePath(p), p).toBe(false);
  });
});

describe("TtlCache", () => {
  it("coalesces concurrent loads and serves from cache within ttl", async () => {
    const c = new TtlCache<number>(1000);
    const load = vi.fn(async () => 7);
    expect(await Promise.all([c.get("k", load), c.get("k", load)])).toEqual([7, 7]);
    expect(await c.get("k", load)).toBe(7);
    expect(load).toHaveBeenCalledTimes(1);
  });
  it("skips caching when cacheIf rejects and evicts least recently used", async () => {
    const c = new TtlCache<number | undefined>(1000, 2);
    const miss = vi.fn(async () => undefined);
    await c.get("m", miss, (v) => v !== undefined);
    await c.get("m", miss, (v) => v !== undefined);
    expect(miss).toHaveBeenCalledTimes(2);
    await c.get("a", async () => 1);
    await c.get("b", async () => 2);
    await c.get("a", async () => 9); // touch a
    await c.get("c", async () => 3); // evicts b
    expect(await c.get("a", async () => 99)).toBe(1);
    expect(await c.get("b", async () => 22)).toBe(22);
  });
});

describe("runtimeDatabaseUrl", () => {
  it("switches Neon to the pooler with a small pool", () => {
    const u = new URL(runtimeDatabaseUrl("postgresql://u:p@ep-x-1.c-10.eu-central-1.aws.neon.tech/db?sslmode=require")!);
    expect(u.hostname).toBe("ep-x-1-pooler.c-10.eu-central-1.aws.neon.tech");
    expect(u.searchParams.get("pgbouncer")).toBe("true");
    expect(u.searchParams.get("connection_limit")).toBe("5");
    expect(u.searchParams.get("sslmode")).toBe("require");
  });
  it("leaves pooler hosts and local databases alone apart from pool size", () => {
    expect(new URL(runtimeDatabaseUrl("postgresql://u:p@ep-x-pooler.aws.neon.tech/db")!).hostname).toBe("ep-x-pooler.aws.neon.tech");
    const local = new URL(runtimeDatabaseUrl("postgresql://u:p@127.0.0.1:5432/db?connection_limit=9")!);
    expect(local.hostname).toBe("127.0.0.1");
    expect(local.searchParams.get("connection_limit")).toBe("9");
    expect(local.searchParams.has("pgbouncer")).toBe(false);
  });
});

describe("readCapped", () => {
  it("reads small bodies and refuses oversized ones", async () => {
    expect(await readCapped(new Response('{"a":1}'), 100, "t")).toBe('{"a":1}');
    await expect(readCapped(new Response("x".repeat(200)), 100, "t")).rejects.toThrow(/larger than/);
  });
});
