import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SESSION_COOKIES } from "@/lib/edge-cache";

type Rule = { description: string; expression: string; action_parameters: { cache: boolean; edge_ttl?: { mode: string } } };
const rules: Rule[] = JSON.parse(readFileSync(path.join(process.cwd(), "ops/cloudflare/cache-rules.json"), "utf8")).rules;

// Capacity: without an HTML rule Cloudflare answers every page "DYNAMIC" and each anonymous view renders on the
// 1-CPU app (evidence/load in the portfolio programme). The origin decides what may be cached (lib/edge-cache.ts).
describe("Cloudflare cache rules", () => {
  it("lets the edge cache public HTML only for as long as the origin's Cache-Control allows", () => {
    const html = rules.find((r) => r.description.startsWith("Cache anonymous public HTML"));
    expect(html).toBeDefined();
    expect(html!.action_parameters.cache).toBe(true);
    expect(html!.action_parameters.edge_ttl?.mode).toBe("respect_origin");
    expect(html!.expression).toContain('http.host eq "meet-date-party.com"');
    expect(html!.expression).toContain('not starts_with(http.request.uri.path, "/api/")');
  });

  it("keeps the bypass rule last, covering the API, the admin host and every personalising cookie", () => {
    const bypass = rules.at(-1)!;
    expect(bypass.description.startsWith("Bypass")).toBe(true);
    expect(bypass.action_parameters.cache).toBe(false);
    expect(bypass.expression).toContain('starts_with(http.request.uri.path, "/api/")');
    expect(bypass.expression).toContain('http.host eq "admin.meet-date-party.com"');
    // The image optimizer answers AVIF or WebP by the Accept header, which Cloudflare's cache key ignores.
    expect(bypass.expression).toContain('starts_with(http.request.uri.path, "/_next/image")');
    for (const cookie of SESSION_COOKIES) expect(bypass.expression).toContain(`http.cookie contains "${cookie}`);
  });
});

describe("deploy purges the edge cache", () => {
  it("purges Cloudflare after the new SHA is live, so cached HTML never names deleted build chunks", () => {
    const wf = readFileSync(path.join(process.cwd(), ".github/workflows/deploy.yml"), "utf8");
    const live = wf.indexOf("Wait until the new SHA is live");
    const purge = wf.indexOf("/purge_cache");
    expect(live).toBeGreaterThan(0);
    expect(purge).toBeGreaterThan(live);
    expect(wf).toContain("secrets.CLOUDFLARE_CACHE_PURGE_TOKEN");
  });
});
