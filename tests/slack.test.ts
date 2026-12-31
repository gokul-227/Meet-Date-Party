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
  "ADMIN_HOST",
  "SLACK_RETRY_BASE_MS",
  "SLACK_OPS_ENABLED",
  "SLACK_DRY_RUN",
  "BILLING_ENABLED",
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
    slack.notifyReport("r1", "POST");
    process.env.SLACK_BOT_TOKEN = "xoxb-test";
    slack.notifyReport("r1", "POST");
    await slack.flush();
    expect(f).not.toHaveBeenCalled();
    expect(await slack.post("growth.verify_failed", "x")).toBe(false);
    expect(slack.deliveries().at(-1)?.status).toBe("unconfigured");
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
    expect(await slack.post("moderation.queue", "hello")).toBe(true);
    expect(sentBody(f).text.startsWith("[staging] hello")).toBe(true);
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer xoxb-test");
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
    expect(slack.deliveries().some((d) => d.status === "deduplicated")).toBe(true);
    for (let i = 0; i < 5; i++) slack.notifyReport("r" + i, "USER");
    await slack.flush();
    expect(f).toHaveBeenCalledTimes(4); // 1 error + 3 moderation (limit 3/min)
    expect(slack.deliveries().filter((d) => d.status === "rate_limited")).toHaveLength(2);
  });

  it("never throws or rejects when Slack fails or hangs up", async () => {
    process.env.SLACK_BOT_TOKEN = "xoxb-test";
    process.env.SLACK_CHANNEL_DEFAULT = "C_ALL";
    process.env.SLACK_RETRY_BASE_MS = "1";
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network down"); }));
    expect(() => slack.notifyReport("r", "POST")).not.toThrow();
    await slack.flush();
    expect(await slack.post("moderation.report", "x")).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: false, error: "channel_not_found" }), { status: 200 })));
    expect(await slack.post("moderation.report", "y")).toBe(false);
    expect(warn).toHaveBeenCalled();
    expect(JSON.stringify(warn.mock.calls)).not.toContain("xoxb-test");
  });

  it("queue notices carry the type, item id and admin link only (no titles, no names)", async () => {
    process.env.SLACK_BOT_TOKEN = "xoxb-test";
    process.env.SLACK_CHANNEL_MODERATION = "C_MOD";
    process.env.ADMIN_HOST = "admin.example.test";
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    slack.notifyAdminQueue("venue.claim", "Real Name (@rn) asked to claim Bar.", "/admin/moderation?venueClaim=v1");
    slack.notifyAdminQueue("event.review", "New event awaiting review: Salsa night", "/admin/moderation?event=e2");
    await slack.flush();
    expect(sentBody(f, 0).text).not.toContain("Real Name");
    expect(sentBody(f, 0).text).toContain("https://admin.example.test/admin/moderation?venueClaim=v1");
    expect(sentBody(f, 0).text).toContain("v1");
    expect(sentBody(f, 1).text).not.toContain("Salsa night");
    expect(sentBody(f, 1).text).toContain("event.review");
  });
});

describe("daily digest", () => {
  const counts = {
    users: 10, signups24h: 2, verified24h: 1, activeSubscriptions: 3, payments24h: 2,
    revenue24hCents: 1998, openReports: 1, pendingCreatorVerifications: 0, eventsAwaitingReview: 4,
    supportRequests24h: 0, feedback: 0, inquiries: 0, reports24h: 0,
  };
  it("formats counts", () => {
    const d = formatDigest(counts);
    expect(d.fields.Payments).toBe("2 (19.98)");
    expect(d.fields["Events awaiting review"]).toBe(4);
    expect(d.fields["Support requests"]).toBe(0); // zero is shown as zero
    expect(d.fields["Creator verifications pending"]).toBe(0);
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
      creatorProfile: { count: n }, event: { count: n }, supportTicket: { count: n },
      paymentTransaction: { aggregate: vi.fn(async () => ({ _count: 1, _sum: { amountCents: 500 } })) },
    } as never;
    const at = new Date("2026-12-04T08:00:00Z");
    expect(await maybeSendDigest(fakeDb, at)).toBe(true);
    expect(await maybeSendDigest(fakeDb, at)).toBe(false);
    expect(sentBody(f).text).toContain("daily digest");
  });
});
