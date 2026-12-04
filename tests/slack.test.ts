import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as slack from "@/lib/slack";
import { digestDue, formatDigest, maybeSendDigest, resetDigest } from "@/lib/slack-digest";

const ENV_KEYS = [
  "SLACK_BOT_TOKEN",
  "SLACK_CHANNEL_DEFAULT",
  "SLACK_CHANNEL_SIGNUPS",
  "SLACK_CHANNEL_PAYMENTS",
  "SLACK_CHANNEL_MODERATION",
  "SLACK_CHANNEL_ALERTS_ERRORS",
  "SLACK_CHANNEL_ALERTS_CRITICAL",
  "SLACK_CHANNEL_KPIS",
  "SLACK_MAX_PER_MINUTE",
  "SLACK_KPI_DIGEST_ENABLED",
  "APP_ENV",
  "APP_URL",
];
const saved: Record<string, string | undefined> = {};

function okFetch() {
  return vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
}
function sentBody(f: ReturnType<typeof okFetch>, i = 0) {
  const call = f.mock.calls[i] as unknown as [string, RequestInit];
  return JSON.parse(String(call[1].body)) as { channel: string; text: string };
}

beforeEach(() => {
  for (const k of ENV_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  process.env.APP_ENV = "production";
  slack.reset();
  resetDigest();
});
afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.unstubAllGlobals();
});

describe("slack notifications", () => {
  it("is a no-op without a token or channel", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    slack.notifySignup("ana", "ana@example.com");
    process.env.SLACK_BOT_TOKEN = "xoxb-test";
    slack.notifySignup("ana", "ana@example.com");
    await slack.flush();
    expect(f).not.toHaveBeenCalled();
    expect(await slack.post("signups", "x")).toBe(false);
  });

  it("posts signups with username and email domain only", async () => {
    process.env.SLACK_BOT_TOKEN = "xoxb-test";
    process.env.SLACK_CHANNEL_SIGNUPS = "C_SIGNUPS";
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    slack.notifySignup("ana", "Ana.Person@Example.COM");
    await slack.flush();
    expect(f).toHaveBeenCalledTimes(1);
    const body = sentBody(f);
    expect(body.channel).toBe("C_SIGNUPS");
    expect(body.text).toContain("@ana");
    expect(body.text).toContain("example.com");
    expect(body.text).not.toContain("Ana.Person");
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer xoxb-test");
  });

  it("falls back payments -> signups -> default and prefixes non-production", async () => {
    process.env.SLACK_BOT_TOKEN = "xoxb-test";
    process.env.SLACK_CHANNEL_DEFAULT = "C_ALL";
    process.env.APP_ENV = "staging";
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    expect(slack.channelId("payments")).toBe("C_ALL");
    process.env.SLACK_CHANNEL_SIGNUPS = "C_SIGNUPS";
    expect(slack.channelId("payments")).toBe("C_SIGNUPS");
    expect(slack.channelId("moderation")).toBe("C_ALL");
    expect(await slack.post("moderation", "hello")).toBe(true);
    expect(sentBody(f).text.startsWith("[staging] hello")).toBe(true);
  });

  it("dedups grouped alerts and rate-limits per channel", async () => {
    process.env.SLACK_BOT_TOKEN = "xoxb-test";
    process.env.SLACK_CHANNEL_DEFAULT = "C_ALL";
    process.env.SLACK_MAX_PER_MINUTE = "3";
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    slack.notifyServerError("/api/posts/clxyz1234567890abcdef", "TypeError");
    slack.notifyServerError("/api/posts/clabc0987654321fedcba", "TypeError");
    await slack.flush();
    expect(f).toHaveBeenCalledTimes(1);
    expect(sentBody(f).text).toContain("/api/posts/:id");
    for (let i = 0; i < 5; i++) slack.notifyModeration("r" + i);
    await slack.flush();
    expect(f).toHaveBeenCalledTimes(4); // 1 error + 3 moderation (limit 3/min)
  });

  it("never throws or rejects when Slack fails or hangs up", async () => {
    process.env.SLACK_BOT_TOKEN = "xoxb-test";
    process.env.SLACK_CHANNEL_DEFAULT = "C_ALL";
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network down"); }));
    expect(() => slack.notifyPayment("payment.succeeded")).not.toThrow();
    await slack.flush();
    expect(await slack.post("payments", "x")).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: false, error: "channel_not_found" }), { status: 200 })));
    expect(await slack.post("payments", "y")).toBe(false);
    expect(warn).toHaveBeenCalled();
    expect(JSON.stringify(warn.mock.calls)).not.toContain("xoxb-test");
  });

  it("hides names in venue-claim queue notices", async () => {
    process.env.SLACK_BOT_TOKEN = "xoxb-test";
    process.env.SLACK_CHANNEL_MODERATION = "C_MOD";
    process.env.APP_URL = "https://example.test";
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    slack.notifyAdminQueue("venue.claim", "Real Name (@rn) asked to claim Bar.", "/admin/moderation?venueClaim=1");
    slack.notifyAdminQueue("event.review", "New event awaiting review: Salsa night", "/admin/moderation?event=2");
    await slack.flush();
    expect(sentBody(f, 0).text).not.toContain("Real Name");
    expect(sentBody(f, 0).text).toContain("https://example.test/admin/moderation?venueClaim=1");
    expect(sentBody(f, 1).text).toContain("Salsa night");
  });
});

describe("daily digest", () => {
  const counts = {
    users: 10, signups24h: 2, verified24h: 1, activeSubscriptions: 3, payments24h: 2,
    revenue24hCents: 1998, openReports: 1, pendingCreatorVerifications: 0, eventsAwaitingReview: 4,
  };
  it("formats counts", () => {
    const d = formatDigest(counts);
    expect(d.fields.Payments).toBe("2 (19.98)");
    expect(d.fields["Events awaiting review"]).toBe(4);
  });
  it("is due once per day after 07:05 UTC", async () => {
    expect(digestDue(new Date("2026-12-04T07:00:00Z"))).toBe(false);
    expect(digestDue(new Date("2026-12-04T07:06:00Z"))).toBe(true);
    process.env.SLACK_BOT_TOKEN = "xoxb-test";
    process.env.SLACK_CHANNEL_KPIS = "C_KPI";
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    const n = vi.fn(async () => 1);
    const fakeDb = {
      user: { count: n }, subscription: { count: n }, report: { count: n },
      creatorProfile: { count: n }, event: { count: n },
      paymentTransaction: { aggregate: vi.fn(async () => ({ _count: 1, _sum: { amountCents: 500 } })) },
    } as never;
    const at = new Date("2026-12-04T08:00:00Z");
    expect(await maybeSendDigest(fakeDb, at)).toBe(true);
    expect(await maybeSendDigest(fakeDb, at)).toBe(false);
    expect(sentBody(f).text).toContain("daily digest");
  });
});
