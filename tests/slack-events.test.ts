// Owner Slack alerts: event registry, policies, kill switch, dry run, retry, billing quiet, privacy of moderation
// and member notices, bursts, staff devices, backlogs, weekly digest and milestones. Slack and the database are mocked.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SlackEvent } from "@/lib/slack-events";

const counts = new Map<string, number>();
const audit: { action: string; targetId: string; detail: string }[] = [];
const fake = {
  // hit(): the RateLimit upsert returns the running count per key.
  $queryRaw: vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
    if (!strings.join("?").includes('"RateLimit"')) return [];
    const key = String(values[0]);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return [{ count: counts.get(key) }];
  }),
  auditLog: {
    findMany: vi.fn(async ({ where }: { where: { action: string; targetId: string } }) => audit.filter((a) => a.action === where.action && a.targetId === where.targetId)),
    create: vi.fn(async ({ data }: { data: { action: string; targetId: string; detail: string } }) => (audit.push(data), data)),
  },
  user: { count: vi.fn(async () => 0) },
  report: { count: vi.fn(async () => 0) },
  supportTicket: { create: vi.fn(async () => ({ id: "ticket_ref" })), count: vi.fn(async () => 0) },
  event: { count: vi.fn(async () => 0) },
  importJob: { count: vi.fn(async () => 0) },
  platformSetting: { findMany: vi.fn(async () => []) },
};
vi.mock("@/lib/db", () => ({ db: fake }));

const slack = await import("@/lib/slack");
const events = await import("@/lib/slack-events");
const ops = await import("@/lib/slack-ops");
const { SETTING_SCHEMAS, validateSetting } = await import("@/lib/discovery/admin-config");

const KEYS = ["SLACK_BOT_TOKEN", "SLACK_CHANNEL_DEFAULT", "SLACK_OPS_ENABLED", "SLACK_DRY_RUN", "SLACK_RETRY_BASE_MS", "BILLING_ENABLED", "ADMIN_HOST", "APP_ENV", "DATABASE_URL", "SLACK_MAX_PER_MINUTE"];
const saved: Record<string, string | undefined> = {};

type Sent = { channel: string; text: string; blocks: { type: string; text?: { text: string }; elements?: { text: string }[] }[] };
function okFetch() {
  return vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
}
const bodies = (f: ReturnType<typeof okFetch>) => f.mock.calls.map((c) => JSON.parse(String((c[1] as RequestInit).body)) as Sent);

beforeEach(() => {
  for (const k of KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  process.env.APP_ENV = "production";
  process.env.SLACK_BOT_TOKEN = "xoxb-test";
  process.env.SLACK_CHANNEL_DEFAULT = "C_ALL";
  process.env.SLACK_RETRY_BASE_MS = "1";
  process.env.ADMIN_HOST = "admin.example.test";
  slack.reset();
  events.resetPolicies();
  counts.clear();
  audit.length = 0;
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.unstubAllGlobals();
});

describe("registry", () => {
  it("every event has a channel and severity, and every threshold an allow-listed setting with a console field", () => {
    const fields = readFileSync("src/components/admin/insights.tsx", "utf8");
    for (const [name, e] of Object.entries(events.EVENTS) as [string, SlackEvent][]) {
      expect(Object.keys(slack.CHANNELS)).toContain(e.channel);
      expect(["critical", "error", "warning", "info"]).toContain(e.severity);
      if (e.threshold) {
        expect(SETTING_SCHEMAS).toHaveProperty(e.threshold.key);
        expect(fields).toContain(`"${e.threshold.key}"`);
      }
      expect(name).toMatch(/^[a-z]+\.[a-z_]+$/);
    }
    expect(fields).toContain('"slack.eventsOff"');
  });

  it("every post() and notify() call in src names a registered event", () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = path.join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(f)) files.push(p);
      }
    };
    walk("src");
    const names = new Set(Object.keys(events.EVENTS));
    let seen = 0;
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      if (!/from "@\/lib\/slack"/.test(src) && !f.endsWith(path.join("lib", "slack.ts")) && !f.endsWith("slack-ops.ts")) continue;
      for (const m of src.matchAll(/\b(?:post|notify|slackNotify|slack\.notify)\("([a-z_.]+)"/g)) {
        seen++;
        expect(names, `${f}: ${m[1]}`).toContain(m[1]);
      }
    }
    expect(seen).toBeGreaterThan(20);
  });

  it("the off list accepts registered events only", () => {
    expect(validateSetting("slack.eventsOff", ["moderation.block"]).ok).toBe(true);
    expect(validateSetting("slack.eventsOff", ["nope.event"]).ok).toBe(false);
    expect(validateSetting("slack.authFailureBurst", 0).ok).toBe(false);
    expect(validateSetting("slack.costWarnPercent", 95).ok).toBe(false);
  });
});

describe("notifier", () => {
  it("sends Block Kit with the severity and event, and escapes values", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    expect(await slack.post("incident.opened", ":rotating_light: Incident", { title: "<!channel> & <http://x|y>" })).toBe(true);
    const [b] = bodies(f);
    expect(b.text).toContain("&lt;!channel&gt; &amp; &lt;http://x|y&gt;");
    expect(b.text).not.toContain("<!channel>");
    expect(b.blocks[1].elements?.[0].text).toContain("*MDP · critical*");
    expect(b.blocks[1].elements?.[0].text).toContain("`incident.opened`");
    expect(slack.deliveries().at(-1)).toMatchObject({ event: "incident.opened", status: "sent", attempts: 1 });
  });

  it("kill switch stops posts and slash-command replies; dry run builds but does not send", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    process.env.SLACK_OPS_ENABLED = "false";
    expect(await slack.post("incident.opened", "x")).toBe(false);
    expect(await slack.respond("https://hooks.slack.com/commands/x", { text: "hi" })).toBe(false);
    expect(slack.deliveries().at(-1)?.status).toBe("suppressed");
    delete process.env.SLACK_OPS_ENABLED;
    process.env.SLACK_DRY_RUN = "true";
    expect(await slack.post("incident.opened", "x")).toBe(false);
    expect(await slack.respond("https://hooks.slack.com/commands/x", { text: "hi" })).toBe(false);
    expect(slack.deliveries().at(-1)?.status).toBe("dry_run");
    expect(f).not.toHaveBeenCalled();
  });

  it("retries 5xx and short 429s, not other client errors", async () => {
    let n = 0;
    vi.stubGlobal("fetch", vi.fn(async () => (++n < 3 ? new Response("{}", { status: n === 1 ? 503 : 429, headers: { "retry-after": "0" } }) : new Response(JSON.stringify({ ok: true })))));
    expect(await slack.post("errors.sentry", "x")).toBe(true);
    expect(slack.deliveries().at(-1)).toMatchObject({ status: "sent", attempts: 3 });
    const bad = vi.fn(async () => new Response(JSON.stringify({ ok: false, error: "invalid_auth" }), { status: 200 }));
    vi.stubGlobal("fetch", bad);
    expect(await slack.post("errors.sentry", "y")).toBe(false);
    expect(bad).toHaveBeenCalledTimes(1);
    expect(slack.deliveries().at(-1)).toMatchObject({ status: "rejected", error: "invalid_auth" });
    const long = vi.fn(async () => new Response("{}", { status: 429, headers: { "retry-after": "120" } }));
    vi.stubGlobal("fetch", long);
    expect(await slack.post("errors.sentry", "z")).toBe(false);
    expect(long).toHaveBeenCalledTimes(1);
  });

  it("a switched-off event is not sent unless forced; thresholds can be overridden", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    events.setPolicies({ off: ["moderation.block"], thresholds: { "slack.authFailureBurst": 3 } });
    expect(await slack.post("moderation.block", "x")).toBe(false);
    expect(slack.deliveries().at(-1)?.status).toBe("off");
    expect(await slack.post("moderation.block", "x", undefined, { force: true })).toBe(true);
    expect(events.threshold("security.auth_failures")).toBe(3);
    expect(events.threshold("growth.signup_spike")).toBe(20);
  });

  it("loads policies from settings and keeps the last ones when the database fails", async () => {
    process.env.DATABASE_URL = "postgres://test";
    fake.platformSetting.findMany.mockResolvedValueOnce([{ key: "slack.eventsOff", value: ["digest.weekly"] }, { key: "slack.queueBacklog", value: 9 }] as never);
    await events.refreshPolicies();
    expect(events.isEnabled("digest.weekly")).toBe(false);
    expect(events.threshold("queue.backlog")).toBe(9);
    events.invalidatePolicies();
    fake.platformSetting.findMany.mockRejectedValueOnce(new Error("db down"));
    await events.refreshPolicies();
    expect(events.threshold("queue.backlog")).toBe(9);
  });

  it("payment alerts stay quiet while billing is off", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    slack.notifyPayment("webhook rejected", { status: 400 });
    slack.notifyPayment("payment.succeeded");
    await slack.flush();
    expect(f).not.toHaveBeenCalled();
    process.env.BILLING_ENABLED = "true";
    slack.notifyPayment("webhook rejected", { status: 400 });
    await slack.flush();
    expect(f).toHaveBeenCalledTimes(1);
    expect(slack.deliveries().at(-1)?.event).toBe("payment.failure");
  });
});

describe("privacy", () => {
  it("moderation notices carry the report id, category and queue link only", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    slack.notifyReport("rep_123", "USER", true);
    slack.notifyBlock();
    slack.notifyCreatorVerification("usr_9");
    slack.notifySupportTicket("tkt_7");
    await slack.flush();
    const [report, block, creator, ticket] = bodies(f).map((b) => b.text);
    expect(report).toContain("rep_123");
    expect(report).toContain("USER (matches blocked terms)");
    expect(report).toContain("https://admin.example.test/admin/queue");
    expect(block).not.toMatch(/@|usr_|user/i);
    expect(creator).toContain("usr_9");
    expect(creator).not.toContain("@");
    expect(ticket).toContain("tkt_7");
    expect(ticket).toContain("https://admin.example.test/admin/support");
  });

  it.each([["ENTERPRISE INQUIRY", "growth.inquiry"], ["Critical support", "support.critical"]])("routes %s without content", async (subject, event) => {
    const { createTicket } = await import("@/lib/admin/support");
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    await createTicket({ subject, name: "", email: "private@example.test", message: "private details" }, null, "");
    await slack.flush();
    expect(slack.deliveries().at(-1)?.event).toBe(event);
    expect(bodies(f)[0].text).toContain("ticket_ref");
    expect(JSON.stringify(bodies(f))).not.toContain("private");
  });

  it("producers never pass member usernames, report reasons or ticket subjects", () => {
    const files = ["src/lib/admin/users.ts", "src/lib/slack-commands.ts", "src/lib/admin/support.ts", "src/lib/discovery/handlers/admin.ts", "src/lib/discovery/handlers/social.ts", "src/app/api/[...path]/route.ts"];
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/(?:notifySecurity|notifyReport|notifyBlock|notifyCreatorVerification|notifySupportTicket|slackNotify|slack\.notify[A-Za-z]*)\(([^;]*)\);/g)) {
        expect(m[1], f).not.toMatch(/user: `@\$\{u\.username|target\.username|input\.subject|data\.reason|\.title/);
      }
    }
  });

  it("sign-ups are counted, and only a spike over the threshold is posted (no usernames)", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    events.setPolicies({ thresholds: { "slack.signupSpikePerHour": 3 } });
    for (let i = 0; i < 5; i++) slack.notifySignup();
    await slack.flush();
    expect(f).toHaveBeenCalledTimes(1);
    const [b] = bodies(f);
    expect(b.text).toContain("Sign-up spike");
    expect(b.text).not.toContain("ana");
  });
});

describe("producers", () => {
  it("failed sign-ins and server errors post once when the burst threshold is reached", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    events.setPolicies({ thresholds: { "slack.authFailureBurst": 3, "slack.errorBurst": 2 } });
    const now = Date.UTC(2026, 11, 31, 12, 0);
    const posted = [];
    for (let i = 0; i < 5; i++) posted.push(await ops.authFailure(now));
    expect(posted).toEqual([false, false, true, false, false]);
    slack.notifyServerError("/api/a", "TypeError");
    slack.notifyServerError("/api/b", "TypeError");
    await slack.flush();
    expect(slack.deliveries().filter((d) => d.event === "errors.burst" && d.status === "sent")).toHaveLength(1);
  });

  it("staff new device: the first is recorded quietly, a second device posts with a label only", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    const admin = { id: "adm1", username: "boss", role: "ADMIN" };
    const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";
    expect(await ops.staffDevice(admin, mac)).toBe(false);
    expect(await ops.staffDevice(admin, mac.replace("131.0.0.0", "132.0.1.2"))).toBe(false); // same device, new version
    expect(await ops.staffDevice({ ...admin, role: "MEMBER" }, "Firefox/1")).toBe(false);
    expect(await ops.staffDevice(admin, "Mozilla/5.0 (Windows NT 10.0) Gecko/20100101 Firefox/133.0")).toBe(true);
    expect(audit.map((a) => a.action)).toEqual(["staff.device", "staff.device"]);
    const [b] = bodies(f);
    expect(b.text).toContain("Firefox on Windows");
    expect(b.text).not.toMatch(/\d+\.\d+\.\d+/);
  });

  it("backlogs, AI failures, weekly digest (zeros as zeros) and milestones", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    events.setPolicies({ thresholds: { "slack.queueBacklog": 2, "slack.reportBacklog": 3, "slack.userMilestoneStep": 50 } });
    const now = new Date("2026-12-28T08:00:00Z"); // a Monday
    fake.importJob.count.mockResolvedValueOnce(2);
    fake.report.count.mockResolvedValueOnce(4);
    expect(await ops.backlogs(now)).toEqual(["queue", "reports"]);
    fake.importJob.count.mockResolvedValueOnce(2);
    fake.report.count.mockResolvedValueOnce(4);
    expect(await ops.backlogs(now)).toEqual([]); // once per day
    expect(await ops.aiFailures(1, "", now)).toBe(false);
    expect(await ops.aiFailures(5, "too many failures", now)).toBe(true);
    expect(await ops.weeklyDigest(now)).toBe(true);
    const weekly = bodies(f).at(-1)!.text;
    expect(weekly).toContain("*Sign-ups*: 0");
    expect(weekly).toContain("*Feedback*: 0");
    expect(weekly).toContain("*Enterprise inquiries*: 0");
    fake.user.count.mockResolvedValueOnce(120);
    expect(await ops.milestone(now)).toBe(true);
    fake.user.count.mockResolvedValueOnce(130);
    expect(await ops.milestone(now)).toBe(false);
    expect(bodies(f).at(-1)!.text).toContain("*milestone*: 100");
  });
});

describe("shell senders", () => {
  it("slack-notify.sh honours the kill switch and dry run without calling Slack", () => {
    const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "test", SLACK_OPS_ENABLED: "", SLACK_DRY_RUN: "", SLACK_BOT_TOKEN: "xoxb-test", SLACK_CHANNEL: "C1", MDP_ENV_FILE: "/nonexistent" };
    expect(execFileSync("bash", ["ops/slack-notify.sh", "hi"], { env: { ...env, SLACK_OPS_ENABLED: "false" } }).toString()).toContain("suppressed");
    expect(execFileSync("bash", ["ops/slack-notify.sh", "hi"], { env: { ...env, SLACK_DRY_RUN: "true" } }).toString()).toContain("dry run");
  });

  it("the CI deploy notice and the cron worker honour the kill switch", () => {
    expect(readFileSync(".github/workflows/deploy.yml", "utf8")).toContain('[ "$SLACK_OPS_ENABLED" = "false" ]');
    expect(readFileSync("ops/cloudflare/mdp-job-cron/worker.js", "utf8")).toContain('SLACK_OPS_ENABLED).toLowerCase() === "false"');
    expect(readFileSync("ops/vm/backup/backup.sh", "utf8")).toContain("SLACK_OPS_ENABLED");
  });
});
