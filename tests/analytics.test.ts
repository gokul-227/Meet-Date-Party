// Product analytics (docs/analytics/EVENTS.md): allow-list, browser limits, DNT/GPC, attribution, opaque
// PostHog ids, once-only events, billing gating, deletion/export and the Growth queries on fixture data.
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { createHmac } from "node:crypto";
import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ANONYMOUS_EVENTS, CLIENT_EVENTS, EVENT_NAMES, EVENT_PROPERTIES, ONCE_EVENTS, VOCABULARY, allowedProperties, parseAttribution,
} from "@/lib/analytics/taxonomy";

const SRC = path.resolve(import.meta.dirname, "../src");
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

function storage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("taxonomy", () => {
  it("uses object_action names and every once-only and browser event is known", () => {
    for (const n of EVENT_NAMES) expect(n).toMatch(/^[a-z]+(_[a-z]+)+$/);
    for (const n of [...CLIENT_EVENTS, ...ONCE_EVENTS, ...ANONYMOUS_EVENTS]) expect(EVENT_NAMES).toContain(n);
    expect(EVENT_NAMES).not.toContain("match_created");
    expect(JSON.stringify(VOCABULARY)).not.toMatch(/latitude|neighbou?rhood|street|postcode/);
  });

  it("keeps only allow-listed properties with token values", () => {
    expect(allowedProperties("search_performed", { area: "events", results: 3, q: "techno berlin", city: "berlin" })).toEqual({ area: "events", results: 3 });
    expect(allowedProperties("feature_used", { feature: "my secret date" })).toEqual({});
    expect(allowedProperties("feature_used", { feature: "dating", match: "anna" })).toEqual({ feature: "dating" });
    expect(allowedProperties("signup_completed", { utm_campaign: "Spring Launch", email: "a@b.c", utm_source: "a@b.c" })).toEqual({ utm_campaign: "spring_launch" });
    expect(allowedProperties("search_performed", { results: -2 })).toEqual({});
  });

  it("every call site sends a known event with allow-listed literal properties", () => {
    let seen = 0;
    for (const file of files(SRC)) {
      const text = readFileSync(file, "utf8");
      if (!/record(Event|Once|Subscription)|track(Once)?\(/.test(text)) continue;
      const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const visit = (node: ts.Node) => {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ["recordEvent", "recordOnce", "track", "trackOnce", "recordSubscription"].includes(node.expression.text)) {
          const fn = node.expression.text;
          const nameArg = node.arguments[fn === "trackOnce" ? 1 : 0];
          if (nameArg && ts.isStringLiteral(nameArg)) {
            const name = nameArg.text;
            expect(EVENT_NAMES, `${file}: ${name}`).toContain(name);
            const allowed: readonly string[] = (EVENT_PROPERTIES as Record<string, readonly string[]>)[name];
            const check = (obj: ts.Node | undefined) => {
              if (!obj || !ts.isObjectLiteralExpression(obj)) return;
              for (const p of obj.properties) {
                if ((ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))) {
                  expect(allowed, `${file}: ${name}.${p.name.text}`).toContain(p.name.text);
                }
              }
            };
            const opts = node.arguments[fn === "trackOnce" ? 2 : 1];
            if (fn.startsWith("track")) check(opts);
            else if (opts && ts.isObjectLiteralExpression(opts)) {
              const props = opts.properties.find((p) => ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === "props");
              if (props && ts.isPropertyAssignment(props)) check(props.initializer);
            }
            seen++;
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    expect(seen).toBeGreaterThanOrEqual(15);
  });

  it("parses first-touch attribution, dropping utm_term and free text", () => {
    expect(parseAttribution("utm_source=Newsletter&utm_term=date+night&utm_campaign=Jan%202027&ref=CODE&utm_medium=a%40b.c"))
      .toEqual({ utm_source: "newsletter", utm_campaign: "jan_2027" });
    expect(parseAttribution("x".repeat(700))).toEqual({});
  });
});

describe("browser", () => {
  beforeEach(() => {
    vi.stubGlobal("sessionStorage", storage());
    vi.stubGlobal("navigator", { doNotTrack: null });
  });

  it("sends anonymous events without credentials and drops member-only events when signed out", async () => {
    const send = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", send);
    const { track } = await import("@/lib/analytics/client");
    track("landing_viewed", { page: "events", referrer: "search", url: "/events/secret" });
    track("feature_used", { feature: "dating" });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toBe("/api/analytics/visit");
    expect(send.mock.calls[0][1]).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
    expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({ name: "landing_viewed", props: { page: "events", referrer: "search" } });
    track("feature_used", { feature: "dating" }, true);
    expect(send.mock.calls[1][0]).toBe("/api/analytics/events");
  });

  it.each([[{ doNotTrack: "1" }], [{ globalPrivacyControl: true }]])("DNT / GPC %j: nothing is sent or kept", async (nav) => {
    vi.stubGlobal("navigator", nav);
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const { track, captureAttribution, attributionHeaders } = await import("@/lib/analytics/client");
    track("landing_viewed", { page: "home" });
    captureAttribution("?utm_source=news");
    expect(send).not.toHaveBeenCalled();
    expect(attributionHeaders()).toEqual({});
  });

  it("keeps first-touch utm labels in session storage only, never the invite code", async () => {
    const { captureAttribution, attributionHeaders, clearAttribution, trackOnce } = await import("@/lib/analytics/client");
    captureAttribution("?utm_source=Insta&utm_campaign=summer&utm_term=dating&ref=INVITE1");
    captureAttribution("?utm_source=second");
    const header = attributionHeaders()["X-MDP-Attribution"];
    expect(Object.fromEntries(new URLSearchParams(header))).toEqual({ utm_source: "insta", utm_campaign: "summer" });
    clearAttribution();
    expect(attributionHeaders()).toEqual({});
    const send = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", send);
    trackOnce("landing", "landing_viewed", {});
    trackOnce("landing", "landing_viewed", {});
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("server", () => {
  it("is off without a key, hashes the person with the salt, and sends nothing under DNT/GPC", async () => {
    const { forward, flushForwarding, opaqueId } = await import("@/lib/analytics/server");
    const send = vi.fn().mockResolvedValue(new Response());
    vi.stubGlobal("fetch", send);
    vi.stubEnv("POSTHOG_KEY", "");
    forward("signup_completed", "user-1", { method: "oauth" });
    expect(send).not.toHaveBeenCalled();
    // A key alone (it also feeds the older conversion counter) sends nothing: forwarding needs its own switch.
    vi.stubEnv("POSTHOG_KEY", "phc_fixture");
    vi.stubEnv("POSTHOG_PRODUCT_EVENTS", "");
    forward("signup_completed", "user-1", { method: "oauth" });
    expect(send).not.toHaveBeenCalled();
    vi.stubEnv("POSTHOG_PRODUCT_EVENTS", "on");
    vi.stubEnv("ANALYTICS_ID_SALT", "");
    forward("signup_completed", "user-1", { method: "oauth" });
    await flushForwarding();
    let body = JSON.parse(send.mock.calls[0][1].body);
    expect(body.properties).toMatchObject({ $process_person_profile: false, $geoip_disable: true, method: "oauth" });
    expect(JSON.stringify(body)).not.toContain("user-1");
    vi.stubEnv("ANALYTICS_ID_SALT", "salt");
    forward("signup_completed", "user-1", {});
    await flushForwarding();
    body = JSON.parse(send.mock.calls[1][1].body);
    expect(body.properties.distinct_id).toBe(createHmac("sha256", "salt").update("user:user-1").digest("hex").slice(0, 32));
    expect(opaqueId("user-1")).toBe(body.properties.distinct_id);
    expect(send.mock.calls[1][0]).toBe("https://eu.i.posthog.com/capture/");
    for (const header of [{ dnt: "1" }, { "sec-gpc": "1" }] as Record<string, string>[]) forward("signup_completed", "user-1", {}, new Request("http://x/", { headers: header }));
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("refuses state events from a browser and signed-in-only events from visitors", async () => {
    const { analyticsHandler } = await import("@/lib/discovery/handlers/analytics");
    const ctx = (route: string, name: string, user: unknown = null, headers: Record<string, string> = {}) => ({
      method: "POST", path: route.split("/"), route, url: new URL("http://x/api/" + route), user,
      req: new Request("http://x/api/" + route, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ name }) }),
    });
    for (const name of ["signup_completed", "first_value_reached", "subscription_converted", "search_performed"])
      await expect(analyticsHandler(ctx("analytics/events", name, { id: "u", role: "SUBSCRIBER" }) as never)).rejects.toMatchObject({ status: 422 });
    await expect(analyticsHandler(ctx("analytics/events", "feature_used") as never)).rejects.toMatchObject({ status: 401 });
    await expect(analyticsHandler({ method: "GET", path: ["analytics", "growth"], route: "analytics/growth", user: { role: "SUBSCRIBER" } } as never)).rejects.toMatchObject({ status: 403 });
  });

  it("ignores visits sent from the staff console host and keeps Growth off the public host", async () => {
    vi.stubEnv("ADMIN_HOST", "admin.example.test");
    const { analyticsHandler } = await import("@/lib/discovery/handlers/analytics");
    const { adminHostDecision } = await import("@/lib/discovery/admin-host");
    const record = vi.spyOn(await import("@/lib/analytics/server"), "recordEvent");
    const res = await analyticsHandler({
      method: "POST", path: ["analytics", "visit"], route: "analytics/visit", url: new URL("http://x/api/analytics/visit"), user: null,
      req: new Request("http://x/api/analytics/visit", { method: "POST", headers: { "content-type": "application/json", host: "admin.example.test" }, body: JSON.stringify({ name: "landing_viewed", props: { page: "home" } }) }),
    } as never);
    expect(res?.status).toBe(202);
    expect(record).not.toHaveBeenCalled();
    expect(adminHostDecision("meet.example.test", "/api/analytics/growth", "admin.example.test")).toEqual({ kind: "notFound" });
    expect(adminHostDecision("meet.example.test", "/api/analytics/visit", "admin.example.test")).toEqual({ kind: "next" });
    expect(adminHostDecision("admin.example.test", "/api/analytics/growth", "admin.example.test")).toEqual({ kind: "next" });
  });

  it("the older conversion counter sends nothing under DNT / GPC", async () => {
    const { withAnalyticsRequest } = await import("@/lib/analytics/server");
    const { captureConversion } = await import("@/lib/discovery/conversion");
    const send = vi.fn().mockResolvedValue(new Response());
    vi.stubGlobal("fetch", send);
    vi.stubEnv("POSTHOG_KEY", "phc_fixture");
    for (const header of [{ dnt: "1" }, { "sec-gpc": "1" }] as Record<string, string>[])
      await withAnalyticsRequest(new Request("http://x/", { headers: header }), () => captureConversion("completed", "going"));
    expect(send).not.toHaveBeenCalled();
    await withAnalyticsRequest(new Request("http://x/"), () => captureConversion("completed", "going"));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("records subscription events only while billing is on", async () => {
    const server = await import("@/lib/analytics/server");
    vi.stubEnv("PAYMENT_MODE", "");
    expect(server.billingOn()).toBe(false);
    vi.stubEnv("PAYMENT_MODE", "sandbox");
    expect(server.billingOn()).toBe(true);
  });
});

describe.runIf(process.env.DATABASE_URL)("database", async () => {
  const { db } = await import("@/lib/db");
  const { recordEvent, recordOnce, recordSubscription } = await import("@/lib/analytics/server");
  const { growth } = await import("@/lib/analytics/growth");
  const { analyticsHandler } = await import("@/lib/discovery/handlers/analytics");
  const made: string[] = [];
  async function member(tag: string, createdAt = new Date(), extra: Record<string, unknown> = {}) {
    const username = `an${tag}${Date.now()}${Math.floor(Math.random() * 1e6)}`;
    const u = await db.user.create({ data: { username, email: `${username}@example.invalid`, name: username, createdAt, ageConfirmedAt: createdAt, settings: { create: {} }, ...extra } });
    made.push(u.id);
    return u;
  }
  afterEach(async () => {
    await db.productEvent.deleteMany({ where: { userId: { in: made } } });
    await db.user.deleteMany({ where: { id: { in: made } } });
    made.length = 0;
  });

  it("stores visits without a person, and nothing under DNT", async () => {
    const before = await db.productEvent.count({ where: { name: "landing_viewed" } });
    const visit = (headers: Record<string, string> = {}) => analyticsHandler({
      method: "POST", path: ["analytics", "visit"], route: "analytics/visit", url: new URL("http://x/api/analytics/visit"), user: null,
      req: new Request("http://x/api/analytics/visit", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9", ...headers }, body: JSON.stringify({ name: "landing_viewed", props: { page: "events", where: "Kreuzberg" } }) }),
    } as never);
    expect((await visit())?.status).toBe(202);
    expect((await visit({ dnt: "1" }))?.status).toBe(202);
    expect((await visit({ "sec-gpc": "1" }))?.status).toBe(202);
    const rows = await db.productEvent.findMany({ where: { name: "landing_viewed" }, orderBy: { createdAt: "desc" }, take: 1 });
    expect(await db.productEvent.count({ where: { name: "landing_viewed" } })).toBe(before + 1);
    expect(rows[0]).toMatchObject({ userId: null, props: { page: "events" } });
  });

  it("caps signed-out events per visitor without failing the request", async () => {
    const { visitorQuota } = await import("@/lib/analytics/server");
    const ip = `198.51.100.${Math.floor(Math.random() * 250) + 1}`;
    const req = new Request("http://x/api/search", { headers: { "cf-connecting-ip": ip } });
    const bucket = `test${Date.now()}`;
    expect(await visitorQuota(req, bucket, 2, 60)).toBe(true);
    expect(await visitorQuota(req, bucket, 2, 60)).toBe(true);
    expect(await visitorQuota(req, bucket, 2, 60)).toBe(false);
    const rows = await db.rateLimit.findMany({ where: { key: { startsWith: `analytics-${bucket}:` } } });
    expect(rows).toHaveLength(1);
    expect(rows[0].key).not.toContain(ip);
    await db.rateLimit.deleteMany({ where: { key: { startsWith: `analytics-${bucket}:` } } });
  });

  it("records once-only events once, returning sessions once a day and never on the sign-up day", async () => {
    const fresh = await member("fresh");
    expect(await recordOnce("returning_session", fresh.id)).toBe(false);
    const old = await member("old", new Date(Date.now() - 3 * 86_400_000));
    const results = await Promise.all([1, 2, 3, 4].map(() => recordOnce("returning_session", old.id, { props: { days_since_signup: "d2_7" } })));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await recordOnce("first_value_reached", old.id, { props: { value: "rsvp" } })).toBe(true);
    expect(await recordOnce("first_value_reached", old.id, { props: { value: "outing_created" } })).toBe(false);
    expect(await db.productEvent.count({ where: { userId: old.id } })).toBe(2);
  });

  it("keeps sign-up attribution and subscription events within the allow-list and billing gate", async () => {
    const u = await member("attr");
    await recordEvent("signup_completed", { userId: u.id, props: { method: "email_code", referred: false, utm_source: "insta", utm_term: "dating", city: "berlin" } });
    const row = await db.productEvent.findFirst({ where: { userId: u.id, name: "signup_completed" } });
    expect(row?.props).toEqual({ method: "email_code", referred: false, utm_source: "insta" });
    vi.stubEnv("PAYMENT_MODE", "");
    await recordSubscription("subscription_started", u.id, "tier");
    expect(await db.productEvent.count({ where: { userId: u.id, name: "subscription_started" } })).toBe(0);
    vi.stubEnv("PAYMENT_MODE", "sandbox");
    await recordSubscription("subscription_started", u.id, "tier");
    expect(await db.productEvent.count({ where: { userId: u.id, name: "subscription_started" } })).toBe(1);
  });

  it("exports a member's events and keeps them only as anonymous counts after deletion", async () => {
    const { exportUser } = await import("@/lib/account/deletion");
    const u = await member("export");
    await recordEvent("feature_used", { userId: u.id, props: { feature: "events" } });
    const data = await exportUser(u.id);
    expect(data.productEvents).toEqual([expect.objectContaining({ name: "feature_used", props: { feature: "events" } })]);
    const id = (await db.productEvent.findFirst({ where: { userId: u.id } }))!.id;
    await db.user.delete({ where: { id: u.id } });
    made.splice(made.indexOf(u.id), 1);
    expect(await db.productEvent.findUnique({ where: { id } })).toMatchObject({ userId: null, name: "feature_used" });
    await db.productEvent.delete({ where: { id } });
  });

  it("computes Growth from fixture data, excludes staff and reports young cohorts as not yet known", async () => {
    // A cohort week ten weeks ago (Tuesday noon UTC): three opted-in members, one not opted in, one staff.
    const now = new Date();
    const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 70));
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const start = new Date(monday.getTime() + 36 * 3600_000);
    const a = await member("ga", start), b = await member("gb", start), c = await member("gc", start), d = await member("gd", start);
    const staff = await member("gs", start, { staffRole: "SUPPORT" });
    await db.userSettings.updateMany({ where: { userId: { in: [a.id, b.id, c.id, staff.id] } }, data: { measureReturns: true } });
    const at = (days: number) => new Date(start.getTime() + days * 86_400_000);
    await db.productEvent.createMany({ data: [
      { name: "signup_completed", userId: a.id, props: { utm_source: "growthfixture" }, createdAt: at(0) },
      { name: "first_value_reached", userId: a.id, props: { value: "rsvp" }, createdAt: at(0) },
      { name: "returning_session", userId: a.id, props: {}, createdAt: at(2) }, // D1 only
      { name: "returning_session", userId: b.id, props: {}, createdAt: at(8) }, // D1 and D7
      { name: "returning_session", userId: d.id, props: {}, createdAt: at(40) }, // not opted in: not in cohorts
      { name: "returning_session", userId: staff.id, props: {}, createdAt: at(40) },
      { name: "feature_used", userId: staff.id, props: { feature: "creator" } },
    ] });
    const g = await growth();
    const week = monday.toISOString().slice(0, 10);
    expect(g.cohorts.find((r) => r.week === week)).toEqual({ week, size: 3, d1: 2, d7: 1, d30: 0 });
    expect(g.signupsWeekly.find((w) => w.week === week)?.count).toBe(4);
    expect(g.sources.find((s) => s.source === "growthfixture")?.signups).toBe(1);
    expect(g.features.find((f) => f.feature === "creator")).toBeUndefined();
    expect(g.signupsDaily).toHaveLength(30);
    expect(g.cohorts[0].d30).toBeNull();
  });
});
